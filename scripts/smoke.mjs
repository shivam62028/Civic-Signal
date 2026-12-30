import assert from "node:assert/strict";

const base = process.env.SMOKE_BASE_URL ?? "http://127.0.0.1:3000";
const origin = new URL(base).origin;
const deadline = Date.now() + 120_000;

async function get(path) {
  const response = await fetch(new URL(path, base), { signal: AbortSignal.timeout(8000) });
  const contentType = response.headers.get("content-type") ?? "";
  return { response, body: contentType.includes("json") ? await response.json() : await response.text() };
}

while (true) {
  try {
    const { response, body } = await get("/api/health");
    if (response.ok && body.status === "ok" && body.database === "connected") break;
  } catch { /* Wait for the app and database to become ready. */ }
  if (Date.now() >= deadline) throw new Error("Database readiness did not pass within 120 seconds.");
  await new Promise((resolve) => setTimeout(resolve, 2000));
}

const live = await get("/api/live");
assert.equal(live.response.status, 200);
assert.equal(live.body.status, "ok");

const complaints = await get("/api/complaints");
assert.equal(complaints.response.status, 401);

for (const [path, expected] of [["/", "Your neighbourhood."], ["/worker", "Worker sign in"]]) {
  const page = await get(path);
  assert.equal(page.response.status, 200);
  assert.ok(page.body.includes(expected), `${path} is missing expected content`);
}

async function login(username) {
  const response = await fetch(new URL("/api/worker/login", base), { method: "POST", headers: { "Content-Type": "application/json", Origin: origin }, body: JSON.stringify({ username, password: "CivicLocalWorkerPass2026!" }) });
  assert.equal(response.status, 200);
  assert.ok(!response.headers.get("set-cookie").includes("; Secure"), "HTTP localhost must accept the worker session cookie");
  return response.headers.get("set-cookie").split(";")[0];
}
const adminCookie = await login("demo");
const workerCookie = await login("field-worker");
const protectedList = await fetch(new URL("/api/complaints", base), { headers: { Cookie: workerCookie } });
assert.equal(protectedList.status, 200);
assert.ok(Array.isArray((await protectedList.json()).complaints));

const photo = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLytQAAAABJRU5ErkJggg==";
const created = await fetch(new URL("/api/complaints", base), { method: "POST", headers: { "Content-Type": "application/json", Origin: origin }, body: JSON.stringify({ title: "Smoke test drain", description: "Blocked drain for CI smoke test", address: "125 5th Avenue", borough: "Manhattan", photo }) });
assert.equal(created.status, 201);
const report = (await created.json()).complaint;
assert.equal(report.hasEvidence, 1);
assert.ok(report.dueAt);
const tracked = await get(`/api/track/${report.id}`);
assert.equal(tracked.response.status, 200);
assert.equal(tracked.body.report.id, report.id);
assert.equal(tracked.body.report.title, report.title);
const evidencePath = `/api/complaints/${report.id}/evidence`;
assert.equal((await fetch(new URL(evidencePath, base))).status, 401);
assert.equal((await fetch(new URL(evidencePath, base), { headers: { Cookie: workerCookie } })).status, 200);
const workerUpdate = await fetch(new URL("/api/complaints", base), { method: "PATCH", headers: { "Content-Type": "application/json", Cookie: workerCookie, Origin: origin }, body: JSON.stringify({ id: report.id, status: "progress", category: "Parks" }) });
assert.equal(workerUpdate.status, 403);
const confirm = await fetch(new URL("/api/complaints", base), { method: "PATCH", headers: { "Content-Type": "application/json", Cookie: workerCookie, Origin: origin }, body: JSON.stringify({ id: report.id, status: report.status, category: report.category, confirmCategory: true }) });
assert.equal(confirm.status, 200);
assert.ok((await confirm.json()).complaint.categoryReviewedAt);
const adminUpdate = await fetch(new URL("/api/complaints", base), { method: "PATCH", headers: { "Content-Type": "application/json", Cookie: adminCookie, Origin: origin }, body: JSON.stringify({ id: report.id, status: "progress", category: report.category }) });
assert.equal(adminUpdate.status, 200);
const audit = await fetch(new URL(`/api/complaints/${report.id}/audit`, base), { headers: { Cookie: adminCookie } });
assert.ok((await audit.json()).events.length >= 2);
const mlPerformance = await fetch(new URL("/api/worker/ml-performance", base), { headers: { Cookie: adminCookie } });
assert.ok((await mlPerformance.json()).reviewed >= 1);
assert.equal((await fetch(new URL("/api/metrics", base))).status, 401);
const metrics = await fetch(new URL("/api/metrics", base), { headers: { Authorization: "Bearer civic-local-metrics-only" } });
assert.equal(metrics.status, 200);
assert.ok((await metrics.text()).includes("civic_reports_count"));
assert.equal((await fetch(new URL("/api/cron/escalate", base))).status, 401);
const escalation = await fetch(new URL("/api/cron/escalate", base), { headers: { Authorization: "Bearer civic-local-cron-secret-only" } });
assert.equal(escalation.status, 200);

const prediction = await fetch(new URL("/api/routing-preview", base), {
  method: "POST", headers: { "Content-Type": "application/json", Origin: origin }, body: JSON.stringify({ text: "Street light out at the intersection" }),
});
assert.equal(prediction.status, 200);
const result = await prediction.json();
assert.equal(typeof result.routing.category, "string");
const pothole = await fetch(new URL("/api/routing-preview", base), {
  method: "POST", headers: { "Content-Type": "application/json", Origin: origin }, body: JSON.stringify({ text: "Pothole near bus stop" }),
});
assert.equal(pothole.status, 200);
const potholeResult = await pothole.json();
assert.equal(potholeResult.routing.category, "Roads");
assert.ok(potholeResult.reviewReasons.length > 0);

console.log("Smoke test passed: health, staff auth, roles, evidence, audit, reports, and ML routing.");

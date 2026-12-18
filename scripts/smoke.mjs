import assert from "node:assert/strict";

const base = process.env.SMOKE_BASE_URL ?? "http://127.0.0.1:3000";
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
assert.equal(complaints.response.status, 200);
assert.ok(Array.isArray(complaints.body.complaints));

for (const [path, expected] of [["/", "Your neighbourhood."], ["/worker", "Worker workspace"]]) {
  const page = await get(path);
  assert.equal(page.response.status, 200);
  assert.ok(page.body.includes(expected), `${path} is missing expected content`);
}

const prediction = await fetch(new URL("/api/routing-preview", base), {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: "Street light out at the intersection" }),
});
assert.equal(prediction.status, 200);
const result = await prediction.json();
assert.equal(typeof result.routing.category, "string");

console.log("Smoke test passed: liveness, database readiness, report API, both portals, and ML routing.");

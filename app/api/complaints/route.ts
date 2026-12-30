import { desc, eq, sql as drizzleSql } from "drizzle-orm";
import { getDb } from "../../../db";
import { complaints } from "../../../db/schema";
import { CATEGORIES, duplicateScore, reviewReasons } from "../../../lib/triage";

import { routeComplaint } from "../../../lib/routing-model";
import { checkLocation } from "../../../lib/location-check";
import { requestSession, sameOrigin } from "../../../lib/worker-auth";
import { rateLimit } from "../../../lib/rate-limit";
import { auditReport, dueAtFor, notifyStatus } from "../../../lib/report-ops";
import { readJsonBody } from "../../../lib/request-body";

export async function GET(request: Request) {
  if (!requestSession(request)) return Response.json({ error: "Worker sign-in required." }, { status: 401 });
  try {
    const rows = await (await getDb()).select().from(complaints).orderBy(desc(complaints.createdAt)).limit(200);
    return Response.json({ complaints: rows });
  } catch (error) {
    console.error("Report list failed", error);
    return Response.json({ error: "Reports are temporarily unavailable." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "Invalid request origin." }, { status: 403 });
  try {
    if (!await rateLimit(request, "complaint-create", 10, 3600)) return Response.json({ error: "Too many reports from this connection. Try again later." }, { status: 429 });
    const body = await readJsonBody<Record<string, unknown>>(request, 2_000_000);
    const title = String(body.title ?? "").trim();
    const description = String(body.description ?? "").trim();
    const address = String(body.address ?? "").trim();
    const borough = String(body.borough ?? "").trim();
    const contactEmail = String(body.contactEmail ?? "").trim().toLowerCase();
    const photo = typeof body.photo === "string" ? body.photo : "";
    if (contactEmail && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail) || contactEmail.length > 254)) return Response.json({ error: "Enter a valid email address." }, { status: 400 });
    if (photo && !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(photo)) return Response.json({ error: "Upload a JPEG, PNG, or WebP image." }, { status: 400 });
    const imageBytes = photo ? Buffer.from(photo.slice(photo.indexOf(",") + 1), "base64") : null;
    if (imageBytes && imageBytes.length > 1_000_000) return Response.json({ error: "Photo must be under 1 MB." }, { status: 413 });
    const mime = photo ? photo.slice(5, photo.indexOf(";")) : "";
    const genuineImage = !imageBytes || (mime === "image/png" && imageBytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))) || (mime === "image/jpeg" && imageBytes.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex"))) || (mime === "image/webp" && imageBytes.toString("ascii", 0, 4) === "RIFF" && imageBytes.toString("ascii", 8, 12) === "WEBP");
    if (!genuineImage) return Response.json({ error: "Photo content does not match its image type." }, { status: 400 });
    if (title.length < 5 || title.length > 120 || description.length < 10 || description.length > 2000 || address.length < 5 || address.length > 200 || !["Bronx", "Brooklyn", "Manhattan", "Queens", "Staten Island"].includes(borough)) {
      return Response.json({ error: "Please provide a title, description, valid NYC borough, and street address." }, { status: 400 });
    }
    const suggestion = routeComplaint(`${title} ${description}`);
    const location = await checkLocation(address, borough, `${title} ${description}`);
    const db = await getDb();
    const recent = await db.select().from(complaints).orderBy(desc(complaints.createdAt)).limit(200);
    const candidate = recent.map((item) => ({ item, score: duplicateScore({ title, description, address, borough }, item) })).sort((a, b) => b.score - a.score)[0];
    const duplicateOf = candidate && candidate.score >= 0.65 ? candidate.item.id : null;
    const now = new Date().toISOString();
    const complaint = await db.transaction(async (tx) => {
      const [item] = await tx.insert(complaints).values({
        id: crypto.randomUUID(), title, description, address, borough,
        latitude: location.latitude, longitude: location.longitude, locationStatus: location.status,
        category: suggestion.category, suggestedCategory: suggestion.category,
        confidence: suggestion.confidence, modelVersion: suggestion.modelVersion,
        status: reviewReasons(suggestion, duplicateOf).length || location.status === "no-asset" || location.status === "unlocated" ? "review" : "new",
        duplicateOf, createdAt: now, updatedAt: now,
        contactEmail: contactEmail || null, dueAt: dueAtFor(suggestion.category, now), hasEvidence: imageBytes ? 1 : 0,
      }).returning();
      if (imageBytes) await tx.execute(drizzleSql`INSERT INTO complaint_evidence (complaint_id, mime, bytes, created_at) VALUES (${item.id}, ${mime}, ${imageBytes}, ${now})`);
      await tx.execute(drizzleSql`INSERT INTO complaint_audit (complaint_id, actor, action, details, created_at) VALUES (${item.id}, 'resident', 'created', ${JSON.stringify({ category: item.category, status: item.status, evidence: Boolean(imageBytes) })}::jsonb, ${now})`);
      return item;
    });
    return Response.json({ complaint }, { status: 201 });
  } catch (error) {
    console.error("Report creation failed", error);
    return Response.json({ error: "Could not save the report. Please try again." }, { status: 503 });
  }
}

export async function PATCH(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "Invalid request origin." }, { status: 403 });
  const session = requestSession(request);
  if (!session) return Response.json({ error: "Worker sign-in required." }, { status: 401 });
  try {
    const body = await readJsonBody<Record<string, unknown>>(request, 10_000);
    const id = String(body.id ?? "");
    const status = String(body.status ?? "");
    const category = String(body.category ?? "");
    const confirmCategory = body.confirmCategory === true;
    if (!id || !["new", "review", "progress", "resolved"].includes(status) || !CATEGORIES.includes(category as typeof CATEGORIES[number])) {
      return Response.json({ error: "Invalid update." }, { status: 400 });
    }
    const db = await getDb();
    const [previous] = await db.select().from(complaints).where(eq(complaints.id, id)).limit(1);
    if (!previous) return Response.json({ error: "Complaint not found." }, { status: 404 });
    if (session.role !== "admin" && (category !== previous.category || (status !== previous.status && !["progress", "resolved"].includes(status)))) return Response.json({ error: "Administrator access required for this change." }, { status: 403 });
    const now = new Date().toISOString();
    const complaint = await db.transaction(async (tx) => {
      const [item] = await tx.update(complaints).set({ status, category, dueAt: category === previous.category ? previous.dueAt : dueAtFor(category, previous.createdAt), categoryReviewedAt: confirmCategory || category !== previous.category ? now : previous.categoryReviewedAt, updatedAt: now }).where(eq(complaints.id, id)).returning();
      if (item) await tx.execute(drizzleSql`INSERT INTO complaint_audit (complaint_id, actor, action, details, created_at) VALUES (${id}, ${session.username}, ${confirmCategory ? "category_confirmed" : "updated"}, ${JSON.stringify({ fromStatus: previous.status, toStatus: status, fromCategory: previous.category, toCategory: category })}::jsonb, ${now})`);
      return item;
    });
    if (!complaint) return Response.json({ error: "Complaint not found." }, { status: 404 });
    if (previous.status !== status) {
      const notification = await notifyStatus(complaint.contactEmail, complaint.title, id, status);
      try { await auditReport(id, "system", "notification", { result: notification }); }
      catch (error) { console.error("Notification audit failed", error); }
    }
    return Response.json({ complaint });
  } catch (error) {
    console.error("Report update failed", error);
    return Response.json({ error: "Could not update the report. Please try again." }, { status: 503 });
  }
}

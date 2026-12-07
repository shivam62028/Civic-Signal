import { desc, eq } from "drizzle-orm";
import { getDb } from "../../../db";
import { complaints } from "../../../db/schema";
import { CATEGORIES, duplicateScore, reviewReasons } from "../../../lib/triage";

import { routeComplaint } from "../../../lib/routing-model";
import { checkLocation } from "../../../lib/location-check";

export async function GET() {
  try {
    const rows = await (await getDb()).select().from(complaints).orderBy(desc(complaints.createdAt)).limit(200);
    return Response.json({ complaints: rows });
  } catch (error) {
    return Response.json({ error: String(error) }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json() as Record<string, unknown>;
    const title = String(body.title ?? "").trim();
    const description = String(body.description ?? "").trim();
    const address = String(body.address ?? "").trim();
    const borough = String(body.borough ?? "").trim();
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
    const [complaint] = await db.insert(complaints).values({
      id: crypto.randomUUID(), title, description, address, borough,
      latitude: location.latitude, longitude: location.longitude, locationStatus: location.status,
      category: suggestion.category, suggestedCategory: suggestion.category,
      confidence: suggestion.confidence, modelVersion: suggestion.modelVersion,
      status: reviewReasons(suggestion, duplicateOf).length || location.status === "no-asset" || location.status === "unlocated" ? "review" : "new",
      duplicateOf, createdAt: now, updatedAt: now,
    }).returning();
    return Response.json({ complaint }, { status: 201 });
  } catch (error) {
    return Response.json({ error: String(error) }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json() as Record<string, unknown>;
    const id = String(body.id ?? "");
    const status = String(body.status ?? "");
    const category = String(body.category ?? "");
    if (!id || !["new", "review", "progress", "resolved"].includes(status) || !CATEGORIES.includes(category as typeof CATEGORIES[number])) {
      return Response.json({ error: "Invalid update." }, { status: 400 });
    }
    const [complaint] = await (await getDb()).update(complaints).set({ status, category, updatedAt: new Date().toISOString() }).where(eq(complaints.id, id)).returning();
    if (!complaint) return Response.json({ error: "Complaint not found." }, { status: 404 });
    return Response.json({ complaint });
  } catch (error) {
    return Response.json({ error: String(error) }, { status: 500 });
  }
}

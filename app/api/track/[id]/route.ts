import { eq } from "drizzle-orm";
import { getDb } from "../../../../db";
import { complaints } from "../../../../db/schema";
import { rateLimit } from "../../../../lib/rate-limit";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!await rateLimit(request, "track-report", 60, 3600)) return Response.json({ error: "Too many lookups. Try again later." }, { status: 429 });
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(id)) return Response.json({ error: "Enter a valid report reference." }, { status: 400 });
  try {
    const [report] = await (await getDb()).select({ id: complaints.id, title: complaints.title, borough: complaints.borough, status: complaints.status, category: complaints.category, createdAt: complaints.createdAt, updatedAt: complaints.updatedAt }).from(complaints).where(eq(complaints.id, id)).limit(1);
    if (!report) return Response.json({ error: "No report found for that reference." }, { status: 404 });
    return Response.json({ report }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Report status is temporarily unavailable." }, { status: 503 });
  }
}

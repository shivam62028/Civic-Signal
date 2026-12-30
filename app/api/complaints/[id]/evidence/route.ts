import { getSqlClient } from "../../../../../db";
import { requestSession } from "../../../../../lib/worker-auth";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!requestSession(request)) return Response.json({ error: "Worker sign-in required." }, { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: "Invalid reference." }, { status: 400 });
  const sql = await getSqlClient();
  const [row] = await sql`SELECT mime, bytes FROM complaint_evidence WHERE complaint_id = ${id}`;
  if (!row) return Response.json({ error: "No evidence attached." }, { status: 404 });
  return new Response(new Uint8Array(row.bytes), { headers: { "Content-Type": row.mime, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox" } });
}

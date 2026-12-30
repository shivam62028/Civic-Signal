import { getSqlClient } from "../../../../../db";
import { requestSession } from "../../../../../lib/worker-auth";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!requestSession(request)) return Response.json({ error: "Worker sign-in required." }, { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: "Invalid reference." }, { status: 400 });
  const sql = await getSqlClient();
  const rows = await sql`SELECT actor, action, details, created_at FROM complaint_audit WHERE complaint_id = ${id} ORDER BY id DESC LIMIT 100`;
  return Response.json({ events: rows }, { headers: { "Cache-Control": "private, no-store" } });
}

import { getSqlClient } from "../../../../db";
import { requestSession } from "../../../../lib/worker-auth";

export async function GET(request: Request) {
  if (!requestSession(request)) return Response.json({ error: "Worker sign-in required." }, { status: 401 });
  const sql = await getSqlClient();
  const [row] = await sql`SELECT count(*)::int AS reviewed, count(*) FILTER (WHERE category = suggested_category)::int AS agreed FROM complaints WHERE category_reviewed_at IS NOT NULL`;
  return Response.json({ reviewed: row.reviewed, agreed: row.agreed, agreement: row.reviewed ? Number(row.agreed) / Number(row.reviewed) : null, note: "Agreement on staff-checked resident reports. This is not an independent test accuracy." }, { headers: { "Cache-Control": "private, no-store" } });
}

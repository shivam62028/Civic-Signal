import { getSqlClient } from "../../../../db";
import { auditReport, notifyStatus } from "../../../../lib/report-ops";

export async function GET(request: Request) {
  if (!process.env.CRON_SECRET || request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) return Response.json({ error: "Unauthorized." }, { status: 401 });
  const sql = await getSqlClient();
  await sql`DELETE FROM api_rate_limits WHERE reset_at < now() - interval '1 day'`;
  const now = new Date().toISOString();
  const rows = await sql`UPDATE complaints SET escalated_at = ${now}, status = 'review', updated_at = ${now} WHERE id IN (SELECT id FROM complaints WHERE due_at < ${now} AND escalated_at IS NULL AND status <> 'resolved' ORDER BY due_at LIMIT 100 FOR UPDATE SKIP LOCKED) RETURNING id, title, contact_email`;
  const results = await Promise.allSettled(rows.map(async (row) => {
    await auditReport(row.id, "system", "sla_escalated", { reason: "SLA deadline passed" });
    const result = await notifyStatus(row.contact_email, row.title, row.id, "review");
    await auditReport(row.id, "system", "notification", { result });
  }));
  return Response.json({ escalated: rows.length, auditFailures: results.filter((result) => result.status === "rejected").length });
}

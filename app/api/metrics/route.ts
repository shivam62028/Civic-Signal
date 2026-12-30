import { getSqlClient } from "../../../db";

export async function GET(request: Request) {
  if (!process.env.METRICS_TOKEN || request.headers.get("authorization") !== `Bearer ${process.env.METRICS_TOKEN}`) return new Response("Unauthorized", { status: 401 });
  const sql = await getSqlClient();
  const counts = await sql`SELECT status, count(*)::int AS count FROM complaints GROUP BY status`;
  const [total] = await sql`SELECT count(*)::int AS count, count(*) FILTER (WHERE due_at < ${new Date().toISOString()} AND status <> 'resolved')::int AS overdue FROM complaints`;
  const [events] = await sql`SELECT count(*) FILTER (WHERE action = 'sla_escalated')::int AS escalations, count(*) FILTER (WHERE action = 'notification' AND details->>'result' = 'failed')::int AS failed_notifications FROM complaint_audit`;
  const lines = ["# HELP civic_reports_total Total reports by status", "# TYPE civic_reports_total gauge", ...counts.map((row) => `civic_reports_total{status="${row.status}"} ${row.count}`), "# HELP civic_reports_overdue Reports past their SLA deadline", "# TYPE civic_reports_overdue gauge", `civic_reports_overdue ${total.overdue}`, "# HELP civic_reports_count All reports", "# TYPE civic_reports_count gauge", `civic_reports_count ${total.count}`, "# TYPE civic_sla_escalations_total counter", `civic_sla_escalations_total ${events.escalations}`, "# TYPE civic_notification_failures_total counter", `civic_notification_failures_total ${events.failed_notifications}`];
  return new Response(lines.join("\n") + "\n", { headers: { "Content-Type": "text/plain; version=0.0.4", "Cache-Control": "no-store" } });
}

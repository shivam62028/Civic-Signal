import "server-only";
import { getSqlClient } from "../db";

export function dueAtFor(category: string, createdAt: string) {
  const hours = category === "Water" || category === "Streetlights" ? 24 : category === "Roads" || category === "Sanitation" ? 48 : 72;
  return new Date(new Date(createdAt).getTime() + hours * 3_600_000).toISOString();
}

export async function auditReport(complaintId: string, actor: string, action: string, details: Record<string, unknown>) {
  const sql = await getSqlClient();
  await sql`INSERT INTO complaint_audit (complaint_id, actor, action, details, created_at) VALUES (${complaintId}, ${actor}, ${action}, ${JSON.stringify(details)}::jsonb, ${new Date().toISOString()})`;
}

export async function notifyStatus(email: string | null, title: string, reference: string, status: string) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.NOTIFICATION_FROM_EMAIL;
  if (!email || !key || !from) return "not-configured";
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [email], subject: `Civic Signal report ${reference.slice(0, 8)} updated`, text: `Your report "${title}" is now ${status}. Reference: ${reference}. Check its progress in the Civic Signal resident portal.` }),
      signal: AbortSignal.timeout(4000),
    });
    return response.ok ? "sent" : "failed";
  } catch { return "failed"; }
}

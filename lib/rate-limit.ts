import "server-only";
import { createHash } from "node:crypto";
import { getSqlClient } from "../db";

export async function rateLimit(request: Request, scope: string, limit: number, windowSeconds: number) {
  const ip = request.headers.get("x-vercel-forwarded-for")?.split(",")[0] ?? request.headers.get("x-forwarded-for")?.split(",")[0] ?? "unknown";
  const key = createHash("sha256").update(`${scope}:${ip.trim()}`).digest("hex");
  const sql = await getSqlClient();
  const [row] = await sql`
    INSERT INTO api_rate_limits (key, count, reset_at)
    VALUES (${key}, 1, now() + (${windowSeconds} * interval '1 second'))
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN api_rate_limits.reset_at <= now() THEN 1 ELSE api_rate_limits.count + 1 END,
      reset_at = CASE WHEN api_rate_limits.reset_at <= now() THEN now() + (${windowSeconds} * interval '1 second') ELSE api_rate_limits.reset_at END
    RETURNING count
  `;
  return Number(row.count) <= limit;
}

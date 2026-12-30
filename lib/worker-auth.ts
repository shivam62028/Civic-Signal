import "server-only";
import { createHmac, scryptSync, timingSafeEqual } from "node:crypto";

export type WorkerRole = "worker" | "admin";
export type WorkerSession = { username: string; role: WorkerRole; expires: number };
export const SESSION_COOKIE = "civic_worker_session";

export function secureCookieAttribute(request: Request) {
  if (process.env.VERCEL) return "; Secure";
  const protocol = request.headers.get("x-forwarded-proto")?.split(",")[0].trim() ?? new URL(request.url).protocol.slice(0, -1);
  const host = request.headers.get("host") ?? new URL(request.url).host;
  const localHttp = protocol === "http" && /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|app)(?::\d+)?$/i.test(host);
  return localHttp ? "" : "; Secure";
}

function signingKey() {
  const secret = process.env.WORKER_SESSION_SECRET;
  if (!secret || secret.length < 32) return null;
  return secret;
}

export function authConfigured() {
  return Boolean(signingKey() && process.env.WORKER_USERS_JSON);
}

export function authenticate(username: string, password: string): WorkerSession | null {
  if (!signingKey() || !process.env.WORKER_USERS_JSON) return null;
  let users: Array<{ username: string; role: WorkerRole; salt: string; hash: string }>;
  try { users = JSON.parse(process.env.WORKER_USERS_JSON); }
  catch { return null; }
  const user = users.find((item) => item.username === username && ["worker", "admin"].includes(item.role));
  if (!user || !/^[a-f\d]{32,}$/i.test(user.salt) || !/^[a-f\d]{128}$/i.test(user.hash)) return null;
  const actual = scryptSync(password, Buffer.from(user.salt, "hex"), 64);
  const expected = Buffer.from(user.hash, "hex");
  if (!timingSafeEqual(actual, expected)) return null;
  return { username: user.username, role: user.role, expires: Date.now() + 8 * 60 * 60 * 1000 };
}

export function createSession(session: WorkerSession) {
  const payload = Buffer.from(JSON.stringify(session)).toString("base64url");
  const signature = createHmac("sha256", signingKey()!).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

export function readSession(token: string | undefined): WorkerSession | null {
  const key = signingKey();
  if (!key || !token) return null;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra) return null;
  const expected = createHmac("sha256", key).update(payload).digest();
  let given: Buffer;
  try { given = Buffer.from(signature, "base64url"); }
  catch { return null; }
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const value = JSON.parse(Buffer.from(payload, "base64url").toString()) as WorkerSession;
    return value.expires > Date.now() && typeof value.username === "string" && ["worker", "admin"].includes(value.role) ? value : null;
  } catch { return null; }
}

export function requestSession(request: Request) {
  const token = request.headers.get("cookie")?.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${SESSION_COOKIE}=`))?.slice(SESSION_COOKIE.length + 1);
  return readSession(token);
}

export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return request.headers.get("sec-fetch-site") !== "cross-site";
  if (origin === new URL(request.url).origin) return true;
  try {
    const originUrl = new URL(origin);
    const host = request.headers.get("host");
    const protocol = request.headers.get("x-forwarded-proto") ?? new URL(request.url).protocol.slice(0, -1);
    return Boolean(host && originUrl.host === host && originUrl.protocol === `${protocol}:`);
  } catch { return false; }
}

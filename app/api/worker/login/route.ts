import { authenticate, authConfigured, createSession, sameOrigin, secureCookieAttribute, SESSION_COOKIE } from "../../../../lib/worker-auth";
import { rateLimit } from "../../../../lib/rate-limit";
import { readJsonBody } from "../../../../lib/request-body";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "Invalid request origin." }, { status: 403 });
  if (!authConfigured()) return Response.json({ error: "Worker access has not been configured by the administrator." }, { status: 503 });
  try {
    if (!await rateLimit(request, "worker-login", 8, 900)) return Response.json({ error: "Too many sign-in attempts. Try again in 15 minutes." }, { status: 429 });
    const body = await readJsonBody<{ username?: string; password?: string }>(request, 4_000);
    const session = authenticate(String(body.username ?? ""), String(body.password ?? ""));
    if (!session) return Response.json({ error: "Invalid username or password." }, { status: 401 });
    const response = Response.json({ username: session.username, role: session.role });
    response.headers.set("Set-Cookie", `${SESSION_COOKIE}=${createSession(session)}; HttpOnly${secureCookieAttribute(request)}; SameSite=Strict; Path=/; Max-Age=28800`);
    return response;
  } catch {
    return Response.json({ error: "Sign-in is temporarily unavailable." }, { status: 503 });
  }
}

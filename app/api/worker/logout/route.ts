import { sameOrigin, secureCookieAttribute, SESSION_COOKIE } from "../../../../lib/worker-auth";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "Invalid request origin." }, { status: 403 });
  const response = Response.json({ ok: true });
  response.headers.set("Set-Cookie", `${SESSION_COOKIE}=; HttpOnly${secureCookieAttribute(request)}; SameSite=Strict; Path=/; Max-Age=0`);
  return response;
}

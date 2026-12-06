import { predictRoute, routeComplaint } from "../../../lib/routing-model";
import { suggestCategory } from "../../../lib/triage";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as { text?: unknown } | null;
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  if (text.length < 5 || text.length > 2121) {
    return Response.json({ error: "Enter between 5 and 2,121 characters." }, { status: 400 });
  }
  const model = predictRoute(text);
  return Response.json({
    model,
    baseline: suggestCategory(text),
    routing: routeComplaint(text, model),
  });
}

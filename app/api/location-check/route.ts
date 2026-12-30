import { checkLocation } from "../../../lib/location-check";
import { rateLimit } from "../../../lib/rate-limit";

export async function GET(request: Request) {
  if (!await rateLimit(request, "location-check", 120, 3600)) return Response.json({ error: "Too many location checks. Try again later." }, { status: 429 });
  const url = new URL(request.url);
  const address = (url.searchParams.get("address") ?? "").trim();
  const borough = (url.searchParams.get("borough") ?? "").trim();
  const issue = (url.searchParams.get("issue") ?? "").trim();
  if (address.length < 5 || address.length > 200 || issue.length > 2000 || !["Bronx", "Brooklyn", "Manhattan", "Queens", "Staten Island"].includes(borough)) {
    return Response.json({ error: "Enter a valid NYC street address and borough." }, { status: 400 });
  }
  return Response.json(await checkLocation(address, borough, issue));
}

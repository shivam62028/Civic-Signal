export type MapAsset = { id: string; latitude: number; longitude: number; distanceMeters: number };
export type LocationCheck = {
  status: "asset-nearby" | "no-asset" | "address-only" | "unlocated";
  latitude: number | null;
  longitude: number | null;
  addressLabel: string | null;
  assetType: "catch basin" | null;
  assets: MapAsset[];
  message: string;
};

export function isDrainageIssue(text: string) {
  return /sewag|sewer|drain|catch basin|stormwater|flood/i.test(text);
}

export async function checkLocation(address: string, borough: string, issue: string): Promise<LocationCheck> {
  const unlocated: LocationCheck = { status: "unlocated", latitude: null, longitude: null, addressLabel: null, assetType: null, assets: [], message: "Address could not be placed on the NYC map. Staff should verify it." };
  try {
    const search = new URL("https://geosearch.planninglabs.nyc/v2/search");
    search.searchParams.set("text", `${address}, ${borough}, New York City`);
    search.searchParams.set("size", "5");
    const response = await fetch(search, { signal: AbortSignal.timeout(12000), next: { revalidate: 86400 } });
    if (!response.ok) return unlocated;
    const data = await response.json() as { features?: Array<{ geometry?: { coordinates?: number[] }; properties?: { borough?: string; label?: string; layer?: string } }> };
    const feature = data.features?.find((entry) => entry.properties?.borough?.toLowerCase() === borough.toLowerCase() && entry.geometry?.coordinates?.length === 2 && ["address", "venue"].includes(entry.properties.layer ?? ""));
    if (!feature?.geometry?.coordinates) return unlocated;
    const [longitude, latitude] = feature.geometry.coordinates;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return unlocated;
    const base = { latitude, longitude, addressLabel: feature.properties?.label ?? address, assets: [] as MapAsset[] };
    if (!isDrainageIssue(issue)) return { ...base, status: "address-only", assetType: null, message: "NYC address located. This issue has no public asset layer in this check; staff must assess it." };

    const query = new URL("https://data.cityofnewyork.us/resource/2w2g-fk3i.json");
    query.searchParams.set("$select", "unitid,latitude,longitude");
    query.searchParams.set("$where", `within_circle(the_geom,${latitude},${longitude},120)`);
    query.searchParams.set("$limit", "30");
    const assetsResponse = await fetch(query, { signal: AbortSignal.timeout(12000), next: { revalidate: 86400 } });
    if (!assetsResponse.ok) return { ...base, status: "unlocated", assetType: "catch basin", message: "Address located, but the asset lookup is unavailable. Staff should check the location." };
    const rows = await assetsResponse.json() as Array<{ unitid: string; latitude: string; longitude: string }>;
    const assets = rows.map((row) => {
      const assetLat = Number(row.latitude), assetLon = Number(row.longitude);
      const a = Math.sin((assetLat - latitude) * Math.PI / 360) ** 2 + Math.cos(latitude * Math.PI / 180) * Math.cos(assetLat * Math.PI / 180) * Math.sin((assetLon - longitude) * Math.PI / 360) ** 2;
      return { id: row.unitid, latitude: assetLat, longitude: assetLon, distanceMeters: Math.round(12742000 * Math.asin(Math.sqrt(a))) };
    }).filter((asset) => Number.isFinite(asset.distanceMeters)).sort((a, b) => a.distanceMeters - b.distanceMeters);
    return { ...base, assets, assetType: "catch basin", status: assets.length ? "asset-nearby" : "no-asset", message: assets.length
      ? `${assets.length} mapped catch basin${assets.length === 1 ? "" : "s"} within 120 m. This supports a drainage location, but does not confirm a fault or an underground sewer connection.`
      : "No mapped catch basin within 120 m. This does not rule out a sewer issue; staff should review it." };
  } catch {
    return unlocated;
  }
}

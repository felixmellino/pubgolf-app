import { z } from "zod";
import { authorizeAdmin } from "@/lib/server/auth";
import { HttpError, jsonOk, readJson, toErrorResponse } from "@/lib/server/http";
import { getAdminDb } from "@/lib/server/supabase-admin";
import { filterOpenNearbyBars } from "@/lib/opening-hours";
import type { NearbyBarResult } from "@/lib/places";

const schema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  timeZone: z.string().min(1).max(100),
});

const RADIUS_METERS = 2_000;
const CACHE_MS = 2 * 60_000;
/** Nearest open bars returned to the client; applied after sorting and filtering. */
const MAX_RESULTS = 50;
const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  // Europe-wide regional replica, useful when the global public instance is busy.
  "https://ovp.dresel.systems/api/interpreter",
] as const;
const cache = new Map<string, { at: number; results: NearbyBarResult[] }>();

interface OverpassElement {
  type?: string;
  id?: number;
  lat?: number;
  lon?: number;
  center?: { lat?: number; lon?: number };
  tags?: Record<string, string>;
}

function distanceMeters(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = radians(bLat - aLat);
  const dLng = radians(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(radians(aLat)) * Math.cos(radians(bLat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(6_371_000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)));
}

function formatAddress(tags: Record<string, string>): string {
  const street = [tags["addr:street"], tags["addr:housenumber"]].filter(Boolean).join(" ");
  const city = [tags["addr:postcode"], tags["addr:city"] ?? tags["addr:town"] ?? tags["addr:village"]].filter(Boolean).join(" ");
  return [street, city].filter(Boolean).join(", ");
}

function parseOverpass(json: unknown, lat: number, lng: number): NearbyBarResult[] {
  const elements = (json as { elements?: OverpassElement[] })?.elements ?? [];
  const results: NearbyBarResult[] = [];
  for (const element of elements) {
    const tags = element.tags ?? {};
    const pointLat = element.lat ?? element.center?.lat;
    const pointLng = element.lon ?? element.center?.lon;
    const openingHours = tags.opening_hours?.trim();
    if (!element.type || !element.id || !tags.name?.trim() || !openingHours || pointLat === undefined || pointLng === undefined) continue;
    results.push({
      id: `${element.type}/${element.id}`,
      name: tags.name.trim(),
      address: formatAddress(tags),
      lat: pointLat,
      lng: pointLng,
      kind: tags.amenity ?? "bar",
      openingHours,
      distanceMeters: distanceMeters(lat, lng, pointLat, pointLng),
    });
  }
  return results.sort((a, b) => a.distanceMeters - b.distanceMeters);
}

/** Searches OSM bars with an opening_hours tag around the admin's current location. */
export async function POST(req: Request, ctx: RouteContext<"/api/events/[eventId]/nearby-bars">) {
  try {
    const { eventId } = await ctx.params;
    await authorizeAdmin(req, eventId, getAdminDb());
    const parsed = schema.safeParse(await readJson(req));
    if (!parsed.success) throw new HttpError(400, "Invalid location");
    const { lat, lng, timeZone } = parsed.data;
    try {
      new Intl.DateTimeFormat("en", { timeZone });
    } catch {
      throw new HttpError(400, "Invalid time zone");
    }
    const cacheKey = `${lat.toFixed(3)},${lng.toFixed(3)}`;
    const hit = cache.get(cacheKey);
    if (hit && Date.now() - hit.at < CACHE_MS) return jsonOk({ results: filterOpenNearbyBars(hit.results, timeZone).slice(0, MAX_RESULTS) });

    // No result limit here: Overpass cuts off by element id, not distance, which would drop close bars.
    const query = `[out:json][timeout:9];(nwr(around:${RADIUS_METERS},${lat},${lng})["amenity"~"^(bar|pub|biergarten|nightclub)$"]["name"]["opening_hours"];);out center tags;`;
    let response: Response | null = null;
    for (const endpoint of OVERPASS_ENDPOINTS) {
      try {
        const attempt = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
            "User-Agent": `Pubgolf/1.0 (${process.env.NEXT_PUBLIC_APP_URL ?? "self-hosted"})`,
          },
          body: new URLSearchParams({ data: query }),
          signal: AbortSignal.timeout(10_000),
          cache: "no-store",
        });
        if (attempt.ok) {
          response = attempt;
          break;
        }
      } catch {
        // Try the next public endpoint on timeout or network failure.
      }
    }
    if (!response) throw new HttpError(502, "Nearby place search is temporarily unavailable. Try again in a moment.");
    const candidates = parseOverpass(await response.json(), lat, lng);
    cache.set(cacheKey, { at: Date.now(), results: candidates });
    return jsonOk({ results: filterOpenNearbyBars(candidates, timeZone).slice(0, MAX_RESULTS) });
  } catch (err) {
    return toErrorResponse(err);
  }
}

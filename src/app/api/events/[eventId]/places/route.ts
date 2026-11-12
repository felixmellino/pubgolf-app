import { z } from "zod";
import { parseNominatim, parsePhoton, type PlaceResult } from "@/lib/places";
import { authorizeAdmin } from "@/lib/server/auth";
import { HttpError, jsonOk, readJson, toErrorResponse } from "@/lib/server/http";
import { getAdminDb } from "@/lib/server/supabase-admin";

const schema = z.object({
  q: z.string().trim().min(2, "Type at least 2 characters").max(120),
  /** Bias results towards this point (e.g. the other bars of the route). */
  near: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).nullable().default(null),
});

const CACHE_MS = 10 * 60_000;
const cache = new Map<string, { at: number; results: PlaceResult[] }>();
let lastNominatim = 0;

function userAgent(): string {
  // OSM services ask for an identifying User-Agent.
  return `Pubgolf/1.0 (${process.env.NEXT_PUBLIC_APP_URL ?? "self-hosted"})`;
}

async function photon(q: string, near: { lat: number; lng: number } | null): Promise<PlaceResult[]> {
  const url = new URL("https://photon.komoot.io/api/");
  url.searchParams.set("q", q);
  url.searchParams.set("limit", "8");
  if (near) {
    url.searchParams.set("lat", String(near.lat));
    url.searchParams.set("lon", String(near.lng));
  }
  const res = await fetch(url, { headers: { "User-Agent": userAgent() }, signal: AbortSignal.timeout(3500) });
  if (!res.ok) throw new Error(`photon ${res.status}`);
  return parsePhoton(await res.json());
}

async function nominatim(q: string, near: { lat: number; lng: number } | null): Promise<PlaceResult[]> {
  // Usage policy: at most one request per second, no type-ahead (we only search on submit).
  const wait = lastNominatim + 1100 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastNominatim = Date.now();
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("limit", "8");
  url.searchParams.set("q", q);
  if (near) {
    const d = 0.15; // ~15 km box to prefer nearby results (not a hard limit)
    url.searchParams.set("viewbox", [near.lng - d, near.lat + d, near.lng + d, near.lat - d].join(","));
  }
  const res = await fetch(url, { headers: { "User-Agent": userAgent(), "Accept-Language": "de,en" }, signal: AbortSignal.timeout(6000) });
  if (!res.ok) throw new Error(`nominatim ${res.status}`);
  return parseNominatim(await res.json());
}

/** Admin-only place search for adding bars. Proxied so the OSM services see one identified client. */
export async function POST(req: Request, ctx: RouteContext<"/api/events/[eventId]/places">) {
  try {
    const { eventId } = await ctx.params;
    await authorizeAdmin(req, eventId, getAdminDb());
    const parsed = schema.safeParse(await readJson(req));
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid input");
    const { q, near } = parsed.data;

    const key = `${q.toLowerCase()}|${near ? `${near.lat.toFixed(2)},${near.lng.toFixed(2)}` : ""}`;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < CACHE_MS) return jsonOk({ results: hit.results });

    let results: PlaceResult[] = [];
    try {
      results = await photon(q, near);
    } catch {
      // Photon unavailable/slow → fall back below.
    }
    if (results.length === 0) {
      try {
        results = await nominatim(q, near);
      } catch {
        throw new HttpError(502, "Map search is not reachable right now. Enter the bar by hand.");
      }
    }
    cache.set(key, { at: Date.now(), results });
    return jsonOk({ results });
  } catch (err) {
    return toErrorResponse(err);
  }
}

// Place search results from OpenStreetMap services (Photon, Nominatim),
// normalized to what a bar needs: name, address, coordinates.

export interface PlaceResult {
  /** Stable id, e.g. "node/3644435051". */
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  /** OSM type, e.g. "bar", "pub", "biergarten"; empty if unknown. */
  kind: string;
}

export interface NearbyBarResult extends PlaceResult {
  openingHours: string;
  distanceMeters: number;
}

const NIGHTLIFE = new Set(["bar", "pub", "biergarten", "nightclub", "beer_garden"]);

function formatAddress(a: { street?: string; housenumber?: string; postcode?: string; city?: string }): string {
  const line1 = [a.street, a.housenumber].filter(Boolean).join(" ");
  const line2 = [a.postcode, a.city].filter(Boolean).join(" ");
  return [line1, line2].filter(Boolean).join(", ");
}

/** Bars/pubs first, then everything else; stable within groups. */
export function rankPlaces(list: PlaceResult[]): PlaceResult[] {
  return [...list.filter((p) => NIGHTLIFE.has(p.kind)), ...list.filter((p) => !NIGHTLIFE.has(p.kind))];
}

interface PhotonFeature {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    osm_type?: string;
    osm_id?: number;
    osm_value?: string;
    name?: string;
    street?: string;
    housenumber?: string;
    postcode?: string;
    city?: string;
    town?: string;
    village?: string;
    district?: string;
  };
}

export function parsePhoton(json: unknown): PlaceResult[] {
  const features = (json as { features?: PhotonFeature[] })?.features ?? [];
  const out: PlaceResult[] = [];
  for (const f of features) {
    const c = f.geometry?.coordinates;
    const p = f.properties ?? {};
    if (!c || typeof c[0] !== "number" || typeof c[1] !== "number") continue;
    const address = formatAddress({ street: p.street, housenumber: p.housenumber, postcode: p.postcode, city: p.city ?? p.town ?? p.village });
    const name = p.name || address;
    if (!name) continue;
    out.push({ id: `${p.osm_type ?? "x"}/${p.osm_id ?? out.length}`, name, address, lat: c[1], lng: c[0], kind: p.osm_value ?? "" });
  }
  return rankPlaces(out);
}

interface NominatimItem {
  osm_type?: string;
  osm_id?: number;
  lat?: string;
  lon?: string;
  type?: string;
  name?: string;
  display_name?: string;
  address?: { road?: string; pedestrian?: string; house_number?: string; postcode?: string; city?: string; town?: string; village?: string };
}

export function parseNominatim(json: unknown): PlaceResult[] {
  const items = Array.isArray(json) ? (json as NominatimItem[]) : [];
  const out: PlaceResult[] = [];
  for (const it of items) {
    const lat = Number(it.lat);
    const lng = Number(it.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const a = it.address ?? {};
    const address = formatAddress({ street: a.road ?? a.pedestrian, housenumber: a.house_number, postcode: a.postcode, city: a.city ?? a.town ?? a.village });
    const name = it.name || it.display_name?.split(",")[0]?.trim() || address;
    if (!name) continue;
    out.push({ id: `${it.osm_type ?? "x"}/${it.osm_id ?? out.length}`, name, address, lat, lng, kind: it.type ?? "" });
  }
  return rankPlaces(out);
}

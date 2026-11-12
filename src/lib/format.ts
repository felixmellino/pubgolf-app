import type { BarRow } from "./types";

/** True if the bar has usable coordinates (tolerates older cached data without the fields). */
export function hasCoords<T extends Pick<BarRow, "lat" | "lng">>(bar: T): bar is T & { lat: number; lng: number } {
  return typeof bar.lat === "number" && typeof bar.lng === "number" && Number.isFinite(bar.lat) && Number.isFinite(bar.lng);
}

/** Explicit maps link, otherwise a maps search for the address. */
export function mapsHref(bar: Pick<BarRow, "maps_url" | "address" | "name" | "lat" | "lng">): string | null {
  if (bar.maps_url) return bar.maps_url;
  // Exact position from the map search: opens Google/Apple Maps with directions available.
  if (hasCoords(bar)) return `https://www.google.com/maps/search/?api=1&query=${bar.lat},${bar.lng}`;
  if (!bar.address) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${bar.name}, ${bar.address}`)}`;
}

/** RFC 4122 v4 id generated on the client (idempotency key for queued penalties). */
export function newId(): string {
  const c: Crypto = globalThis.crypto;
  // randomUUID needs a secure context; fall back for plain-http LAN testing.
  if (typeof c.randomUUID === "function") return c.randomUUID();
  const b = c.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function formatStrokesDelta(n: number): string {
  return n > 0 ? `+${n}` : `−${Math.abs(n)}`;
}

/** Formats a DATE column ("YYYY-MM-DD"; tolerates full ISO timestamps). */
export function formatEventDate(value: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" }): string {
  const d = new Date(`${value.slice(0, 10)}T12:00:00`);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString("en-GB", opts);
}

export function timeOf(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

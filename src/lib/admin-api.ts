// Type-only import: erased at build time, so no server code reaches the client bundle.
import type { AdminActionInput } from "./server/admin-actions";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
  /** Network failures and 5xx are worth retrying; 4xx are final. */
  get retryable(): boolean {
    return this.status === 0 || this.status >= 500;
  }
}

async function postJson<T>(url: string, body: unknown, token?: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
      cache: "no-store",
    });
  } catch {
    throw new ApiError(0, "No connection");
  }
  const json = (await res.json().catch(() => ({}))) as { data?: T; error?: string };
  if (!res.ok) throw new ApiError(res.status, json.error ?? `Error ${res.status}`);
  return json.data as T;
}

export function adminRequest<T = unknown>(eventId: string, token: string, action: AdminActionInput): Promise<T> {
  return postJson<T>(`/api/events/${eventId}/admin`, action, token);
}

export function createEvent(input: { name: string; event_date: string; creationCode?: string }) {
  return postJson<{ eventId: string; joinCode: string; token: string }>("/api/events", input);
}

/** Claims a character for this device. 409 → taken (data.playerId = this device's existing pick, if any). */
export async function claimPlayer(eventId: string, playerId: string, deviceToken: string): Promise<{ ok: true } | { ok: false; status: number; error: string; playerId?: string }> {
  let res: Response;
  try {
    res = await fetch(`/api/events/${eventId}/claim`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ playerId, deviceToken }),
      cache: "no-store",
    });
  } catch {
    return { ok: false, status: 0, error: "No connection" };
  }
  if (res.ok) return { ok: true };
  const json = (await res.json().catch(() => ({}))) as { error?: string; playerId?: string };
  return { ok: false, status: res.status, error: json.error ?? `Error ${res.status}`, playerId: json.playerId };
}

export function searchPlaces(eventId: string, token: string, q: string, near: { lat: number; lng: number } | null) {
  return postJson<{ results: import("./places").PlaceResult[] }>(`/api/events/${eventId}/places`, { q, near }, token);
}

export function searchNearbyBars(eventId: string, token: string, lat: number, lng: number, timeZone: string) {
  return postJson<{ results: import("./places").NearbyBarResult[] }>(`/api/events/${eventId}/nearby-bars`, { lat, lng, timeZone }, token);
}

export function resolveAdminToken(token: string) {
  return postJson<{ eventId: string; joinCode: string; name: string }>("/api/admin/session", { token });
}

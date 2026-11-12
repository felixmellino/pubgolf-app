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
    throw new ApiError(0, "Keine Verbindung");
  }
  const json = (await res.json().catch(() => ({}))) as { data?: T; error?: string };
  if (!res.ok) throw new ApiError(res.status, json.error ?? `Fehler ${res.status}`);
  return json.data as T;
}

export function adminRequest<T = unknown>(eventId: string, token: string, action: AdminActionInput): Promise<T> {
  return postJson<T>(`/api/events/${eventId}/admin`, action, token);
}

export function createEvent(input: { name: string; event_date: string; mode: string; creationCode?: string }) {
  return postJson<{ eventId: string; joinCode: string; token: string }>("/api/events", input);
}

export function resolveAdminToken(token: string) {
  return postJson<{ eventId: string; joinCode: string; name: string }>("/api/admin/session", { token });
}

export function joinEvent(eventId: string, input: { name: string; emoji: string }) {
  return postJson<{ player: { id: string; name: string }; created: boolean }>(`/api/events/${eventId}/join`, input);
}

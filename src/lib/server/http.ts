import "server-only";

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function jsonError(status: number, message: string): Response {
  return Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

export function jsonOk(data: unknown = null): Response {
  return Response.json({ ok: true, data }, { headers: { "Cache-Control": "no-store" } });
}

/** Map thrown errors to JSON responses without leaking internals. */
export function toErrorResponse(err: unknown): Response {
  if (err instanceof HttpError) return jsonError(err.status, err.message);
  console.error(err);
  return jsonError(500, "Interner Fehler");
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new HttpError(400, "Ungültiges JSON");
  }
}

/** Throws a mapped HttpError for a Supabase/PostgREST error result. */
export function assertDb(error: { code?: string; message: string } | null): void {
  if (!error) return;
  if (error.code === "23505") throw new HttpError(409, "Existiert bereits");
  if (error.code === "23503") throw new HttpError(409, "Verknüpfter Eintrag fehlt");
  if (error.code === "23514") throw new HttpError(400, "Ungültiger Wert");
  throw new Error(`Database error ${error.code ?? ""}: ${error.message}`);
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

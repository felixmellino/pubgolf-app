import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { HttpError, UUID_RE, assertDb } from "./http";
import { hashToken, tokenMatchesHash } from "./tokens";

export function bearerToken(req: Request): string | null {
  const header = req.headers.get("authorization");
  if (!header) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return match ? match[1] : null;
}

/**
 * Verifies the request carries the admin token for `eventId`.
 * 401 = no token, 403 = wrong token or unknown event (indistinguishable on purpose).
 */
export async function authorizeAdmin(req: Request, eventId: string, db: SupabaseClient): Promise<void> {
  const token = bearerToken(req);
  if (!token) throw new HttpError(401, "Admin token missing");
  if (!UUID_RE.test(eventId) || token.length > 200) throw new HttpError(403, "Access denied");

  const { data, error } = await db
    .from("event_secrets")
    .select("admin_token_hash")
    .eq("event_id", eventId)
    .maybeSingle();
  assertDb(error);

  // Always run the comparison so timing doesn't reveal whether the event exists.
  const stored = (data?.admin_token_hash as string | undefined) ?? "0".repeat(64);
  const ok = tokenMatchesHash(token, stored);
  if (!data || !ok) throw new HttpError(403, "Access denied");
}

/** Resolves which event an admin token belongs to (used by the /admin?token=… link). */
export async function eventIdForToken(token: string, db: SupabaseClient): Promise<string | null> {
  if (!token || token.length > 200) return null;
  const hash = hashToken(token);
  const { data, error } = await db
    .from("event_secrets")
    .select("event_id, admin_token_hash")
    .eq("admin_token_hash", hash)
    .maybeSingle();
  assertDb(error);
  if (!data || !tokenMatchesHash(token, data.admin_token_hash as string)) return null;
  return data.event_id as string;
}

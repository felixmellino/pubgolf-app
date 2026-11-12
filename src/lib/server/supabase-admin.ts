import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { serverEnv } from "./env";

let client: SupabaseClient | null = null;

/**
 * Service-role client. Bypasses RLS, so it must only ever be used after the
 * caller has been authorized (see auth.ts). Never import this from client code.
 */
export function getAdminDb(): SupabaseClient {
  client ??= createClient(serverEnv.supabaseUrl, serverEnv.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}

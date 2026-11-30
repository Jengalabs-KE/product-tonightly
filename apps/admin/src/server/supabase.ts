import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "./env.ts";

/**
 * A database client that acts as the signed-in staff member: reads go through row-level
 * security with their own token. The console has no service key.
 */
export function staffClient(accessToken: string): SupabaseClient {
  const e = env();
  return createClient(e.supabaseUrl, e.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
}

/** For sign-in only (asking for a code, checking it, refreshing a session). */
export function authClient(): SupabaseClient {
  const e = env();
  return createClient(e.supabaseUrl, e.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

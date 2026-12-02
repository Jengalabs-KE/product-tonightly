import "server-only";

/** Settings, read once per call so tests can change them. See apps/admin/.env.example. */
export function env() {
  const production = process.env.NODE_ENV === "production";
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL ?? "http://127.0.0.1:54421";
  const anonKey = process.env.SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  const requireMfa = process.env.ADMIN_REQUIRE_MFA ? process.env.ADMIN_REQUIRE_MFA === "true" : production;
  return {
    production,
    supabaseUrl,
    anonKey,
    /** Server only. Used for one thing: short-lived links to claim documents. Never sent to the browser. */
    serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || null,
    apiUrl: process.env.ADMIN_API_URL?.trim() || null,
    localDbUrl: production ? null : process.env.ADMIN_LOCAL_DB_URL?.trim() || null,
    requireMfa,
    gatewayHeader: process.env.ADMIN_GATEWAY_HEADER?.trim().toLowerCase() || null,
  };
}

/**
 * PARTIES: "on" or "off". Not set, or any other value: off, everywhere, so nobody turns parties on by
 * accident. Off, no page leads to a party, a party address gets the ordinary "not found" page and the
 * API refuses every party route. Nothing is deleted: switched on again, every party is still there.
 *
 * The API, the web app and the website read `PARTIES`. A phone build can only carry names that start
 * with EXPO_PUBLIC_, so there the same setting is `EXPO_PUBLIC_PARTIES` (features/party/index.tsx).
 */
export function partiesOn(env: Record<string, string | undefined>): boolean {
  return (env.PARTIES ?? "").trim() === "on";
}

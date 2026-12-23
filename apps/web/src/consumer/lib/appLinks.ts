/**
 * The two files a phone reads to learn that this site's plan links (`/p/<code>`) open the Plansy app when it is
 * installed. Both answer 404 until the app's ids are set, so nothing changes before then:
 * - `PLANSY_APPLE_APP_ID`: the Apple team id, a dot, and the bundle id.
 * - `PLANSY_ANDROID_CERT_SHA256`: the signing certificate's SHA-256 fingerprint; more than one with commas.
 * Neither is a secret. The app's side is `apps/mobile/app.config.ts`.
 */
type Env = Record<string, string | undefined>;
export const ANDROID_PACKAGE = "com.jengalabs.plansy";

export function appleAppLinks(env: Env): object | null {
  const id = env.PLANSY_APPLE_APP_ID?.trim() ?? "";
  if (!/^[A-Z0-9]{10}\.[A-Za-z0-9.-]+$/.test(id)) return null;
  return { applinks: { details: [{ appIDs: [id], components: [{ "/": "/p/*" }] }] } };
}

export function androidAppLinks(env: Env): object[] | null {
  const prints = (env.PLANSY_ANDROID_CERT_SHA256 ?? "").split(",").map((s) => s.trim().toUpperCase()).filter(Boolean);
  if (!prints.length || !prints.every((p) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(p))) return null;
  return [{ relation: ["delegate_permission/common.handle_all_urls"], target: { namespace: "android_app", package_name: ANDROID_PACKAGE, sha256_cert_fingerprints: prints } }];
}

/** JSON with no redirect, or a plain 404. */
export const appLinkFile = (body: object | null): Response =>
  body ? Response.json(body, { headers: { "cache-control": "public, max-age=3600" } }) : new Response("Not found", { status: 404 });

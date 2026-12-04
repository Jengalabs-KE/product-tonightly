import type { Context } from "hono";
import type { Deps } from "../../deps";
import { hmac, safeEqual } from "../../lib/crypto";
import { callerIp } from "../../lib/http";
import { ipKey } from "../../lib/limits";
import { verifyAccessToken } from "../auth/tokens";

/**
 * Who a tap is, for counting each person once a day, without storing who they are and without cookies.
 *
 * Order of trust:
 *   1. a signed-in token (Authorization: Bearer): the account;
 *   2. a signed `v` link token the API minted for the app (`?v=`): see `mintVisitorToken`;
 *   3. otherwise a signed-out id worked out on the server: a keyed hash (HMAC, salted with API_HASH_KEY)
 *      of the day, the network (IPv4 address, IPv6 /48) and the `user-agent`. The same browser on one
 *      network counts once a day; another browser or network is another person.
 * /out never sets a cookie and ignores any cookie it is sent. The signed-out id can be made up by anyone
 * (change the user agent), so it stays under the per-network cap. Bearer and `v` cannot be made up, so a
 * crowd on one network (campus, office, carrier NAT) is counted in full. The raw header `x-device-id` is
 * not trusted at all. Nothing stored or logged holds an id, an IP or a user agent: stored keys are an
 * HMAC of the day and the id.
 */

const TOKEN_SECONDS = 24 * 3600;

/** Link token `v`: `id.exp.sig`, minted only by `mintVisitorToken`. */
const signToken = (deps: Deps, id: string, exp: number) => hmac(deps.config.hashKey, `linkout-vt|${id}|${exp}`).slice(0, 32);

const validExp = (expS: string | undefined, nowMs: number): number | null => {
  if (!expS || !/^\d{1,12}$/.test(expS)) return null;
  const exp = Number(expS);
  return exp * 1000 < nowMs || exp * 1000 > nowMs + 2 * TOKEN_SECONDS * 1000 ? null : exp;
};
const validId = (id: string | undefined): id is string => !!id && /^[0-9a-f]{8,64}$/.test(id);

function parseToken(deps: Deps, raw: string | undefined, nowMs: number): string | null {
  if (!raw || raw.length > 200) return null;
  const [id, expS, sig, extra] = raw.split(".");
  const exp = validExp(expS, nowMs);
  if (!validId(id) || exp === null || !sig || extra !== undefined) return null;
  return safeEqual(sig, signToken(deps, id, exp)) ? id : null;
}

/** Account id inside a `v` token: salted hash of the UTC day and the account, so it changes every day and cannot be followed over time. */
const accountId = (deps: Deps, userId: string, nowMs: number): string =>
  hmac(deps.config.hashKey, `linkout-vid|${new Date(nowMs).toISOString().slice(0, 10)}|${userId}`).slice(0, 32);

/**
 * For the app: the `v` value to put on /out links for a signed-in user (valid a day, mint a fresh one
 * when it lapses). The id inside is a salted hash of the account, not the account id.
 */
export function mintVisitorToken(deps: Deps, userId: string, nowMs = Date.now()): string {
  const id = accountId(deps, userId, nowMs);
  const exp = Math.floor(nowMs / 1000) + TOKEN_SECONDS;
  return `${id}.${exp}.${signToken(deps, id, exp)}`;
}

export interface Visitor {
  /** HMAC of the day and the visitor id, for de-duplication. */
  key: string;
  /** HMAC of the day and the network, for the cap on made-up keys; null for ids that cannot be made up (no cap). */
  networkKey: string | null;
}

/** Works out the visitor. Sets nothing on the response. */
export async function identify(deps: Deps, c: Context, day: string, nowMs: number): Promise<Visitor> {
  const ip = ipKey(callerIp(c, deps.config.trustProxy), 48);
  let id: string | null = null;
  const m = /^Bearer\s+(\S+)$/i.exec(c.req.header("authorization") ?? "");
  if (m) {
    const claims = await verifyAccessToken(deps.config, m[1]!);
    if (claims) id = accountId(deps, claims.sub, nowMs);
  }
  id ??= parseToken(deps, c.req.query("v"), nowMs);
  if (id) return { key: hmac(deps.config.hashKey, `linkout|${day}|${id}`), networkKey: null };
  // Signed out: made up by anyone, so it stays under the per-network cap.
  const ua = (c.req.header("user-agent") ?? "").slice(0, 300);
  const anon = hmac(deps.config.hashKey, `linkout-anon|${day}|${ip}|${ua}`).slice(0, 32);
  return {
    key: hmac(deps.config.hashKey, `linkout|${day}|${anon}`),
    networkKey: hmac(deps.config.hashKey, `linkout-net|${day}|${ip}`),
  };
}

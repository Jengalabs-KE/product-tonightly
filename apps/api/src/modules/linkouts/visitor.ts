import type { Context } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { randomBytes } from "node:crypto";
import type { Deps } from "../../deps";
import { hmac, safeEqual } from "../../lib/crypto";
import { callerIp } from "../../lib/http";
import { ipKey } from "../../lib/limits";
import { verifyAccessToken } from "../auth/tokens";

/**
 * Who a tap is, for counting each person once a day, without storing who they are.
 *
 * Order of trust:
 *   1. a signed-in token (Authorization: Bearer): the account;
 *   2. a signed first-party cookie `lo_v` that /out sets on a tap (HttpOnly, SameSite=Lax, a day
 *      long). It comes before `v`, so a friend who opens a link a signed-in user shared still
 *      counts as themselves;
 *   3. a signed `v` link token the API minted for the app (`?v=`): see `mintVisitorToken`. When
 *      there is no cookie yet, the same id is set as the cookie, so a later plain tap is the same person;
 *   4. otherwise this tap is a new visitor and gets a fresh cookie.
 * The IP is never the visitor key. It only feeds the per-network cap, and the cap applies only to
 * visitors anyone can make up (cookie and new visitors). Signed-in accounts (Bearer) and `v` tokens
 * cannot be made up, so a crowd on one network (campus, office, carrier NAT) is counted in full. The raw
 * header `x-device-id` is not trusted at all. Nothing stored holds an id: stored keys are an HMAC
 * of the day and the id, salted with API_HASH_KEY.
 */

const COOKIE = "lo_v";
const TOKEN_SECONDS = 24 * 3600;

const sign = (deps: Deps, id: string, exp: number) => hmac(deps.config.hashKey, `linkout-v|${id}|${exp}`).slice(0, 32);

function parse(deps: Deps, raw: string | undefined, nowMs: number): string | null {
  if (!raw || raw.length > 200) return null;
  const [id, expS, sig, extra] = raw.split(".");
  if (!id || !expS || !sig || extra !== undefined || !/^[0-9a-f]{8,64}$/.test(id) || !/^\d{1,12}$/.test(expS)) return null;
  const exp = Number(expS);
  if (exp * 1000 < nowMs || exp * 1000 > nowMs + 2 * TOKEN_SECONDS * 1000) return null;
  return safeEqual(sig, sign(deps, id, exp)) ? id : null;
}

function mint(deps: Deps, id: string, nowMs: number): string {
  const exp = Math.floor(nowMs / 1000) + TOKEN_SECONDS;
  return `${id}.${exp}.${sign(deps, id, exp)}`;
}

/**
 * For the app: the `v` value to put on /out links for a signed-in user (valid a day, mint a fresh one
 * when it lapses). The id inside is a salted hash of the account, not the account id.
 */
export function mintVisitorToken(deps: Deps, userId: string, nowMs = Date.now()): string {
  return mint(deps, hmac(deps.config.hashKey, `linkout-vid|${userId}`).slice(0, 32), nowMs);
}

export interface Visitor {
  /** HMAC of the day and the visitor id, for de-duplication. */
  key: string;
  /** HMAC of the day and the network, for the cap on made-up keys; null for ids that cannot be made up (no cap). */
  networkKey: string | null;
}

/** Works out the visitor; sets the cookie on the response when the visitor is new. */
export async function identify(deps: Deps, c: Context, day: string, nowMs: number): Promise<Visitor> {
  let id: string | null = null;
  let verified = false; // the id comes from a token only we can sign
  const m = /^Bearer\s+(\S+)$/i.exec(c.req.header("authorization") ?? "");
  if (m) {
    const claims = await verifyAccessToken(deps.config, m[1]!);
    if (claims) {
      id = hmac(deps.config.hashKey, `linkout-vid|${claims.sub}`).slice(0, 32);
      verified = true;
    }
  }
  const cookieId = parse(deps, getCookie(c, COOKIE), nowMs);
  const fromBearer = id !== null;
  if (!id) id = cookieId; // a cookie is made up by anyone, so it stays under the cap
  if (!id) {
    id = parse(deps, c.req.query("v"), nowMs);
    verified = id !== null;
  }
  id ??= randomBytes(16).toString("hex");
  if (!cookieId && !fromBearer) {
    setCookie(c, COOKIE, mint(deps, id, nowMs), {
      httpOnly: true,
      sameSite: "Lax",
      secure: deps.config.env === "production" || deps.config.env === "staging",
      path: "/out",
      maxAge: TOKEN_SECONDS,
    });
  }
  const ip = ipKey(callerIp(c, deps.config.trustProxy), 48);
  return {
    key: hmac(deps.config.hashKey, `linkout|${day}|${id}`),
    networkKey: verified ? null : hmac(deps.config.hashKey, `linkout-net|${day}|${ip}`),
  };
}

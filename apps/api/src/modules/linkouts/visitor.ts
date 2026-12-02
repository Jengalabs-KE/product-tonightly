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
 *   2. a signed `v` link token the API minted for the app (`?v=`), so a plain tap on a link still
 *      carries the person's own id: see `mintVisitorToken`;
 *   3. a signed first-party cookie `lo_v` that /out sets on the first tap (HttpOnly, SameSite=Lax,
 *      a day long);
 *   4. otherwise this tap is a new visitor and gets a fresh cookie.
 * The IP is never the visitor key. It only feeds the per-network cap on made-up keys. The raw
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
  /** HMAC of the day and the network, for the cap on made-up keys. */
  networkKey: string;
}

/** Works out the visitor; sets the cookie on the response when the visitor is new. */
export async function identify(deps: Deps, c: Context, day: string, nowMs: number): Promise<Visitor> {
  let id: string | null = null;
  const m = /^Bearer\s+(\S+)$/i.exec(c.req.header("authorization") ?? "");
  if (m) {
    const claims = await verifyAccessToken(deps.config, m[1]!);
    if (claims) id = hmac(deps.config.hashKey, `linkout-vid|${claims.sub}`).slice(0, 32);
  }
  id ??= parse(deps, c.req.query("v"), nowMs);
  id ??= parse(deps, getCookie(c, COOKIE), nowMs);
  if (!id) {
    id = randomBytes(16).toString("hex");
    setCookie(c, COOKIE, mint(deps, id, nowMs), {
      httpOnly: true,
      sameSite: "Lax",
      secure: deps.config.env === "production" || deps.config.env === "staging",
      path: "/out",
      maxAge: TOKEN_SECONDS,
    });
  }
  const ip = ipKey(callerIp(c, deps.config.trustProxy));
  return {
    key: hmac(deps.config.hashKey, `linkout|${day}|${id}`),
    networkKey: hmac(deps.config.hashKey, `linkout-net|${day}|${ip}`),
  };
}

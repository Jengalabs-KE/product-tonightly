import type { Context } from "hono";
import type { Deps } from "../../deps";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { hmac } from "../../lib/crypto";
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

/**
 * Link token `v`: `sealed.exp`, minted only by `mintVisitorToken`. `sealed` is the visitor id encrypted
 * (AES-256-GCM, key derived from API_HASH_KEY, random IV, the expiry as authenticated data). The URL
 * shows no stable id: two tokens for one person share nothing readable. Any change to either part fails.
 */
const sealKey = (deps: Deps) => createHash("sha256").update(`linkout-vt-key|${deps.config.hashKey}`).digest();

const validExp = (expS: string | undefined, nowMs: number): number | null => {
  if (!expS || !/^\d{1,12}$/.test(expS)) return null;
  const exp = Number(expS);
  return exp * 1000 < nowMs || exp * 1000 > nowMs + 2 * TOKEN_SECONDS * 1000 ? null : exp;
};

function parseToken(deps: Deps, raw: string | undefined, nowMs: number): string | null {
  if (!raw || raw.length > 200) return null;
  const [sealed, expS, extra] = raw.split(".");
  const exp = validExp(expS, nowMs);
  if (!sealed || exp === null || extra !== undefined) return null;
  try {
    const buf = Buffer.from(sealed, "base64url");
    if (buf.length !== 12 + 16 + 16) return null;
    const d = createDecipheriv("aes-256-gcm", sealKey(deps), buf.subarray(0, 12));
    d.setAAD(Buffer.from(String(exp)));
    d.setAuthTag(buf.subarray(28));
    const id = Buffer.concat([d.update(buf.subarray(12, 28)), d.final()]).toString("hex");
    return id;
  } catch {
    return null;
  }
}

/**
 * The stable id of a signed-in account: a salted hash, never the account id. It carries no day: the stored
 * key `linkout|day|id` already does, and the day is the listing's local day, so one person is one id all day.
 */
const accountId = (deps: Deps, userId: string): string => hmac(deps.config.hashKey, `linkout-vid|${userId}`).slice(0, 32);

/**
 * For the app: the `v` value to put on /out links for a signed-in user (valid a day, mint a fresh one
 * when it lapses). The id inside is sealed, so the link shows nothing that is the same from one day to the next.
 */
export function mintVisitorToken(deps: Deps, userId: string, nowMs = Date.now()): string {
  const exp = Math.floor(nowMs / 1000) + TOKEN_SECONDS;
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", sealKey(deps), iv);
  c.setAAD(Buffer.from(String(exp)));
  const ct = Buffer.concat([c.update(Buffer.from(accountId(deps, userId), "hex")), c.final()]);
  return `${Buffer.concat([iv, ct, c.getAuthTag()]).toString("base64url")}.${exp}`;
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
    if (claims) id = accountId(deps, claims.sub);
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

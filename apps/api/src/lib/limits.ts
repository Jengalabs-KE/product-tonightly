import type { LimitClass } from "@tonightly/contracts";
import { isIPv6 } from "node:net";
import type { Db } from "./db";
import { hmac } from "./crypto";
import { rateLimited } from "./errors";

export interface Limit {
  name: string;
  windowSeconds: number;
  max: number;
}

/**
 * Limits per route class (plan/01 6.5: "rate limits by account, device and IP; caps on pitches,
 * follows ..."). A signed-in caller is counted by account; a signed-out caller by IP. Sign-in has
 * extra limits per number, device and IP inside the auth module (plan/01 6.1).
 */
export const CLASS_LIMITS: Record<LimitClass, Limit[]> = {
  otp_start: [{ name: "otp_start.ip.hour", windowSeconds: 3600, max: 30 }],
  otp_verify: [{ name: "otp_verify.ip.hour", windowSeconds: 3600, max: 60 }],
  token: [{ name: "token.minute", windowSeconds: 60, max: 30 }],
  read: [{ name: "read.minute", windowSeconds: 60, max: 600 }],
  write: [{ name: "write.minute", windowSeconds: 60, max: 120 }],
  plan_create: [
    { name: "plan_create.hour", windowSeconds: 3600, max: 10 },
    { name: "plan_create.day", windowSeconds: 86400, max: 20 },
  ],
  pitch: [{ name: "pitch.hour", windowSeconds: 3600, max: 60 }],
  vote: [{ name: "vote.minute", windowSeconds: 60, max: 120 }],
  chat: [{ name: "chat.minute", windowSeconds: 60, max: 30 }],
  follow: [{ name: "follow.day", windowSeconds: 86400, max: 200 }],
  preview: [{ name: "preview.minute", windowSeconds: 60, max: 60 }],
  approval: [{ name: "approval.hour", windowSeconds: 3600, max: 30 }],
  staff: [{ name: "staff.hour", windowSeconds: 3600, max: 2000 }],
};

/**
 * A guest on a plan link, who has no account to count by. Ask Tilly is free, so it has a fair day's
 * worth per guest and per plan (the plan's cap holds when someone leaves and joins again). The place
 * search is counted per guest too.
 */
export const GUEST = {
  askPerGuest: [{ name: "guest_ask.guest.day", windowSeconds: 86400, max: 10 }],
  askPerPlan: [{ name: "guest_ask.plan.day", windowSeconds: 86400, max: 40 }],
  spotsPerGuest: [{ name: "guest_spots.guest.minute", windowSeconds: 60, max: 30 }],
} as const;

/** Sign-in limits (plan/01 6.1: codes expire in 5 minutes, 5 tries, limits per number, device, IP). */
export const OTP = {
  codeSeconds: 300,
  maxAttempts: 5,
  resendSeconds: 30,
  perPhone: [
    { name: "otp.phone.30s", windowSeconds: 30, max: 1 },
    { name: "otp.phone.hour", windowSeconds: 3600, max: 5 },
    { name: "otp.phone.day", windowSeconds: 86400, max: 10 },
  ],
  perDevice: [{ name: "otp.device.hour", windowSeconds: 3600, max: 10 }],
  /** Counted only while the number has a live code (the reserved range below always counts). */
  verifyPerPhone: [{ name: "otp_verify.phone.hour", windowSeconds: 3600, max: 15 }],
  /**
   * The fixed store-review code never expires, so in production every number in the reserved range
   * (the reviewer's and the rest alike, so it can't be picked out) gets tighter caps on tries.
   */
  reservedPerIp: [{ name: "otp_verify.reserved.ip.hour", windowSeconds: 3600, max: 10 }],
  reservedPerPhone: [{ name: "otp_verify.reserved.phone.day", windowSeconds: 86400, max: 40 }],
  /** Always by IP, signed in or not (the route class counts a signed-in caller by account). */
  startPerIp: [{ name: "otp.ip.hour", windowSeconds: 3600, max: 30 }],
  /** An IPv6 site (/48) holds 65,536 /64s: it gets a bigger allowance of its own. */
  startPerSite: [{ name: "otp.ip48.hour", windowSeconds: 3600, max: 100 }],
  verifyPerIp: [{ name: "otp_verify.ip.only.hour", windowSeconds: 3600, max: 60 }],
} as const;

/**
 * Guest links (plan/17 T9): link codes are 10 random characters (about 58 bits), so guessing one is
 * hopeless, but every miss is still counted per address. Past the limit that address gets 429 on
 * every guest-link route, hits and misses alike, so it cannot keep probing. With GUEST_GATEWAY_SECRET
 * set on both sides the address is the guest's own; without it, every guest on the guest site shares
 * the site's address, which is why production refuses to start without the secret (config.ts).
 */
export const GUEST_LINK_MISSES: Limit = { name: "guest.link_miss.hour", windowSeconds: 3600, max: 60 };

/**
 * The key an IP is counted under. IPv6 is counted per /64, the block one customer usually gets, so
 * a caller cannot dodge the limit by walking through their own addresses.
 */
export function ipKey(ip: string, prefix: 48 | 64 = 64): string {
  // An IPv4 address seen through an IPv6 socket (::ffff:1.2.3.4) is still that IPv4 address.
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(ip);
  if (mapped) return mapped[1]!;
  if (!isIPv6(ip)) return ip;
  const [head, tail = ""] = ip.split("::");
  const h = head ? head.split(":") : [];
  const t = tail ? tail.split(":") : [];
  const full = ip.includes("::") ? [...h, ...Array(8 - h.length - t.length).fill("0"), ...t] : h;
  return full.slice(0, prefix / 16).map((g) => g.toLowerCase().replace(/^0+(?=.)/, "")).join(":") + `::/${prefix}`;
}

export class RateLimiter {
  constructor(
    private readonly db: Db,
    private readonly key: string,
  ) {}

  /** Counts one hit against each limit; throws 429 if any is over. All limits are counted. */
  async hit(limits: readonly Limit[], subject: string): Promise<void> {
    if (limits.length === 0) return;
    const results = await this.db.service(null, async (tx) => {
      const out: { allowed: boolean; retryAfterSeconds: number }[] = [];
      for (const l of limits) {
        const bucket = hmac(this.key, `${l.name}:${subject}`).slice(0, 40);
        const [row] = await tx<{ allowed: boolean; retryAfterSeconds: number }[]>`
          select allowed, retry_after_seconds from private.rate_limit_hit(${bucket}, ${l.windowSeconds}, ${l.max})`;
        out.push(row!);
      }
      return out;
    });
    const blocked = results.filter((r) => !r.allowed);
    if (blocked.length) throw rateLimited(Math.max(...blocked.map((b) => b.retryAfterSeconds)));
  }

  /** Throws 429 if this subject has already used up the limit in its current window. Counts nothing. */
  async check(l: Limit, subject: string): Promise<void> {
    const bucket = hmac(this.key, `${l.name}:${subject}`).slice(0, 40);
    const [row] = await this.db.service(null, (tx) => tx<{ over: boolean; retryAfterSeconds: number }[]>`
      with w as (select to_timestamp(floor(extract(epoch from now()) / ${l.windowSeconds}) * ${l.windowSeconds}) as start)
      select coalesce((select r.hits from public.rate_limits r, w where r.bucket = ${bucket} and r.window_start = w.start), 0) >= ${l.max} as over,
             greatest(1, ceil(extract(epoch from ((select start from w) + make_interval(secs => ${l.windowSeconds}) - now())))::integer) as retry_after_seconds`);
    if (row?.over) throw rateLimited(row.retryAfterSeconds);
  }
}

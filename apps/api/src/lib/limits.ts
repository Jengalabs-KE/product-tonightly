import type { LimitClass } from "@tonightly/contracts";
import { BlockList, isIP, isIPv6 } from "node:net";
import type { Db, Tx } from "./db";
import { hmac } from "./crypto";
import { type ApiError, rateLimited } from "./errors";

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
  /**
   * Counts tries at a live code only. Kept above what the other limits allow in an hour (5 codes sent,
   * plus one still open from the hour before, 5 tries each), so those always stop guessing first.
   */
  verifyPerPhone: [{ name: "otp_verify.phone.hour", windowSeconds: 3600, max: 30 }],
  /**
   * The fixed store-review code never expires, so in production every number in the reserved range
   * (the reviewer's and the rest alike, so it can't be picked out) gets tighter caps on tries.
   */
  reservedPerIp: [{ name: "otp_verify.reserved.ip.hour", windowSeconds: 3600, max: 10 }],
  reservedPerPhone: [
    { name: "otp_verify.reserved.phone.hour", windowSeconds: 3600, max: 15 },
    { name: "otp_verify.reserved.phone.day", windowSeconds: 86400, max: 40 },
  ],
  /** Always by IP, signed in or not (the route class counts a signed-in caller by account). */
  startPerIp: [{ name: "otp.ip.hour", windowSeconds: 3600, max: 30 }],
  /** An IPv6 site (/48) holds 65,536 /64s: it gets a bigger allowance of its own. */
  startPerSite: [{ name: "otp.ip48.hour", windowSeconds: 3600, max: 100 }],
  verifyPerIp: [{ name: "otp_verify.ip.only.hour", windowSeconds: 3600, max: 60 }],
} as const;

/**
 * Tester invite codes (pt1): only refused tries count, per address and for everyone together. Over a
 * limit, no code is looked at until the window ends, right or wrong. The total's windows are short, so
 * someone filling it on purpose holds testers up for minutes, not a day. People already signed in are
 * not touched.
 */
export const TESTER = {
  wrongPerIp: [
    { name: "tester.wrong.ip.hour", windowSeconds: 3600, max: 10 },
    { name: "tester.wrong.ip.day", windowSeconds: 86400, max: 30 },
  ],
  wrongPerSite: [{ name: "tester.wrong.ip48.hour", windowSeconds: 3600, max: 30 }],
  wrongTotal: [{ name: "tester.wrong.total.10min", windowSeconds: 600, max: 60 }],
} as const;

/**
 * Guest links (plan/17 T9): link codes are 10 random characters (about 58 bits), so guessing one is
 * hopeless, but every miss is still counted per address. Past the limit that address gets 429 on
 * every guest-link route and link preview (lib/link-misses.ts), hits and misses alike, so it cannot
 * keep probing. The address is the visitor's own when the front door passes it on and, for calls made by
 * the guest site's server, when GUEST_GATEWAY_SECRET is set on both sides (production refuses to start
 * without it, config.ts). When it is not known, GUEST_LINK_MISSES_SHARED applies: see `linkMissLimit`.
 */
export const GUEST_LINK_MISSES: Limit = { name: "guest.link_miss.hour", windowSeconds: 3600, max: 60 };

/**
 * For an address many visitors stand behind. One person's wrong codes must not shut everyone out, so it
 * is far above what a busy night of mistyped and forgotten links makes, and still nothing against 58 bits.
 */
export const GUEST_LINK_MISSES_SHARED: Limit = { name: "guest.link_miss.shared.hour", windowSeconds: 3600, max: 6000 };

const INTERNAL = new BlockList();
for (const [net, prefix] of [["127.0.0.0", 8], ["10.0.0.0", 8], ["172.16.0.0", 12], ["192.168.0.0", 16], ["169.254.0.0", 16]] as const)
  INTERNAL.addSubnet(net, prefix, "ipv4");
INTERNAL.addAddress("::1", "ipv6");
INTERNAL.addSubnet("fc00::", 7, "ipv6");
INTERNAL.addSubnet("fe80::", 10, "ipv6");

/**
 * True when `ip` is one of our own machines (or not known at all), not a visitor: the guest site's server
 * without the shared secret, or a door that cannot see who is behind it. No visitor from the internet has
 * such an address, and a caller cannot claim one: `callerIp` takes addresses only from our own servers.
 */
export function isSharedAddress(ip: string): boolean {
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(ip)?.[1];
  const addr = mapped ?? ip;
  const v = isIP(addr);
  return v === 0 || INTERNAL.check(addr, v === 6 ? "ipv6" : "ipv4");
}

/** The wrong-code limit for this address. */
export const linkMissLimit = (ip: string): Limit => (isSharedAddress(ip) ? GUEST_LINK_MISSES_SHARED : GUEST_LINK_MISSES);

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

export interface Refused {
  name: string;
  retryAfterSeconds: number;
}

/** The 429 for the limits that are over: wait for the longest of them. */
export function refusal(refused: readonly Refused[]): ApiError {
  return rateLimited(Math.max(...refused.map((r) => r.retryAfterSeconds)));
}

class Over extends Error {
  readonly refused: Refused[] = [];
}

/** The longest a call waits for a place that another call holds. Long enough for a crowd's burst to pass. */
const PLACE_WAIT_MS = 5000;

/**
 * The calls in this process that hold, ask for or wait for a place in one bucket (`RateLimiter.reserve`).
 * It only decides who asks the database next; the database alone decides who gets a place. Somebody is
 * always `busy` while others wait, so whoever ends last either lets the next one in or refuses them all.
 */
class Line {
  /** Calls holding a place or asking for one. */
  private busy = 0;
  /** Places given back while nobody waited: a call refused at that same moment asks once more. */
  private spare = 0;
  private readonly waiting = new Set<{ go: () => void; refuse: () => void }>();
  private refused: ApiError | null = null;

  constructor(private readonly onEmpty: () => void) {}

  /** Behind those already waiting; straight on when nobody is. */
  async enter(until: number): Promise<void> {
    if (this.waiting.size) await this.wait(until);
    else this.busy++;
  }

  took(): void {
    if (this.spare > 0) this.spare--;
  }

  /** The database had no place. Returns when it is worth asking again; throws the 429 when it is not. */
  async full(refused: ApiError, until: number): Promise<void> {
    this.refused = refused;
    if (this.spare > 0) {
      this.spare--;
      return;
    }
    if (this.busy === 1) {
      this.leave(false);
      throw refused;
    }
    this.busy--;
    await this.wait(until);
  }

  /** A call is done with its place; `free` when somebody else can have it. */
  leave(free: boolean): void {
    if (free) {
      const [next] = this.waiting;
      if (next) return next.go(); // takes over this call's part in `busy`
      this.spare++;
    }
    if (--this.busy > 0) return;
    for (const w of [...this.waiting]) w.refuse();
    this.onEmpty();
  }

  private wait(until: number): Promise<void> {
    return new Promise((resolve, reject) => {
      const end = (then: () => void) => () => {
        clearTimeout(timer);
        this.waiting.delete(w);
        then();
      };
      const w = { go: end(resolve), refuse: end(() => reject(this.refused!)) };
      const timer = setTimeout(w.refuse, Math.max(0, until - Date.now()));
      this.waiting.add(w);
    });
  }
}

export class RateLimiter {
  private readonly lines = new Map<string, Line>();

  constructor(
    private readonly db: Db,
    private readonly key: string,
    private readonly waitMs = PLACE_WAIT_MS,
  ) {}

  /** Counts one hit against each limit; throws 429 if any is over. All limits are counted. */
  async hit(limits: readonly Limit[], subject: string): Promise<void> {
    if (limits.length === 0) return;
    const refused = await this.db.service(null, (tx) => this.countIn(tx, limits, subject));
    if (refused.length) throw refusal(refused);
  }

  /**
   * Counts one hit against each limit inside the caller's own transaction, and returns the limits that
   * are over (none: go on). The caller must let the transaction commit, or the hit is not saved.
   */
  async countIn(tx: Tx, limits: readonly Limit[], subject: string): Promise<Refused[]> {
    const refused: Refused[] = [];
    for (const l of limits) {
      const bucket = hmac(this.key, `${l.name}:${subject}`).slice(0, 40);
      const [row] = await tx<{ allowed: boolean; retryAfterSeconds: number }[]>`
        select allowed, retry_after_seconds from private.rate_limit_hit(${bucket}, ${l.windowSeconds}, ${l.max})`;
      if (!row!.allowed) refused.push({ name: l.name, retryAfterSeconds: row!.retryAfterSeconds });
    }
    return refused;
  }

  /**
   * All or nothing: counts one hit against every limit of every subject, or, if any of them is over,
   * counts nothing and returns the ones that are over. For limits on things done (codes sent), where a
   * refused request must not use up what is left.
   */
  async take(entries: readonly { limits: readonly Limit[]; subject: string }[]): Promise<Refused[]> {
    const over = new Over();
    try {
      await this.db.service(null, async (tx) => {
        for (const e of entries) over.refused.push(...(await this.countIn(tx, e.limits, e.subject)));
        if (over.refused.length) throw over; // rolls the counts back
      });
    } catch (e) {
      if (e !== over) throw e;
    }
    return over.refused;
  }

  /**
   * Takes one place under the limit, or throws 429 and counts nothing. For limits where only some
   * outcomes count: call the function it returns once the outcome is known, with `true` to give the
   * place back (to the window it was taken from) and `false` to leave it counted.
   *
   * When every place is taken but calls in this process still hold some, the caller waits for one of them
   * to end (at most `waitMs`) before it is refused. Nothing gets in without a place, so what is counted
   * is as exact as without the wait. Calls held by another process are not waited for.
   */
  async reserve(l: Limit, subject: string): Promise<(giveBack: boolean) => Promise<void>> {
    const bucket = hmac(this.key, `${l.name}:${subject}`).slice(0, 40);
    const line = this.lines.get(bucket) ?? new Line(() => this.lines.delete(bucket));
    this.lines.set(bucket, line);
    const until = Date.now() + this.waitMs;
    await line.enter(until);
    let start: Date;
    for (;;) {
      let got: Date | Refused[];
      try {
        got = await this.takePlace(l, subject);
      } catch (e) {
        line.leave(true); // the place this call was let in for is still free
        throw e;
      }
      if (got instanceof Date) {
        start = got;
        line.took();
        break;
      }
      await line.full(refusal(got), until);
    }
    return async (giveBack) => {
      let back = false;
      try {
        if (giveBack) {
          await this.db.service(null, (tx) => tx`
            update public.rate_limits set hits = hits - 1, updated_at = now()
             where bucket = ${bucket} and window_start = ${start} and hits > 0`);
          back = true;
        }
      } finally {
        line.leave(back);
      }
    };
  }

  /** Counts one hit and returns the start of its window, or counts nothing and returns the refusal. */
  private async takePlace(l: Limit, subject: string): Promise<Date | Refused[]> {
    const over = new Over();
    try {
      return await this.db.service(null, async (tx) => {
        over.refused.push(...(await this.countIn(tx, [l], subject)));
        if (over.refused.length) throw over; // rolls the count back
        // now() is the transaction's, so this is the window rate_limit_hit just counted in.
        const [w] = await tx<{ start: Date }[]>`
          select to_timestamp(floor(extract(epoch from now()) / ${l.windowSeconds}) * ${l.windowSeconds}) as start`;
        return w!.start;
      });
    } catch (e) {
      if (e !== over) throw e;
      return over.refused;
    }
  }

  /** The limits this subject has already used up, read inside the caller's transaction. Counts nothing. */
  async overIn(tx: Tx, limits: readonly Limit[], subject: string): Promise<Refused[]> {
    const refused: Refused[] = [];
    for (const l of limits) {
      const bucket = hmac(this.key, `${l.name}:${subject}`).slice(0, 40);
      const [row] = await tx<{ over: boolean; retryAfterSeconds: number }[]>`
        with w as (select to_timestamp(floor(extract(epoch from now()) / ${l.windowSeconds}) * ${l.windowSeconds}) as start)
        select coalesce((select r.hits from public.rate_limits r, w where r.bucket = ${bucket} and r.window_start = w.start), 0) >= ${l.max} as over,
               greatest(1, ceil(extract(epoch from ((select start from w) + make_interval(secs => ${l.windowSeconds}) - now())))::integer) as retry_after_seconds`;
      if (row?.over) refused.push({ name: l.name, retryAfterSeconds: row.retryAfterSeconds });
    }
    return refused;
  }
}

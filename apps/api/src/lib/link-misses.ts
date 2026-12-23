/**
 * Counting wrong link codes (GUEST_LINK_MISSES, lib/limits.ts) on the public link previews, in the
 * same bucket as the guest routes, so neither is a way round the other.
 */
import { ApiError } from "./errors";
import { GUEST_LINK_MISSES, ipKey, type RateLimiter } from "./limits";

/**
 * Runs `open` if this address has a miss left. The miss is taken before the code is looked up and
 * given back unless the code turns out wrong (`not_found`), so guesses sent all at once cannot get
 * more answers than are left.
 */
export async function countingLinkMisses<T>(limiter: RateLimiter, ip: string, open: () => Promise<T>): Promise<T> {
  const giveBack = await limiter.reserve(GUEST_LINK_MISSES, `ip:${ipKey(ip)}`);
  let missed = false;
  try {
    return await open();
  } catch (e) {
    missed = e instanceof ApiError && e.code === "not_found";
    throw e;
  } finally {
    // A count that cannot be given back must not break an answer that is ready.
    if (!missed) await giveBack().catch(() => undefined);
  }
}

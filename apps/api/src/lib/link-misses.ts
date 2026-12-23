/**
 * Counting wrong link codes (`linkMissLimit`, lib/limits.ts) on the guest-link routes and the public
 * link previews, in one bucket, so neither is a way round the other.
 */
import { ApiError, EndedLink } from "./errors";
import { ipKey, linkMissLimit, type RateLimiter } from "./limits";

/**
 * Runs `open` if this address has a miss left. The miss is taken before the code is looked up and
 * given back unless the code turns out wrong (`wrong`: the error code this route answers then), so
 * guesses sent all at once cannot get more answers than are left. Good calls that find every miss held by
 * calls still running wait for one of those to end, instead of being refused because of each other.
 * A link that has ended (`EndedLink`) is a real code, not a guess: a crowd opening an old link on one
 * mobile network must not use up the misses of everyone there.
 */
export async function countingLinkMisses<T>(
  limiter: RateLimiter,
  ip: string,
  open: () => Promise<T>,
  wrong: "not_found" | "link_gone" = "not_found",
): Promise<T> {
  const done = await limiter.reserve(linkMissLimit(ip), `ip:${ipKey(ip)}`);
  let missed = false;
  try {
    return await open();
  } catch (e) {
    missed = e instanceof ApiError && e.code === wrong && !(e instanceof EndedLink);
    throw e;
  } finally {
    // A count that cannot be given back must not break an answer that is ready.
    await done(!missed).catch(() => undefined);
  }
}

import type { Kv } from "./kv";

const lines = new WeakMap<Kv, Map<string, Promise<unknown>>>();
/** A read of the phone's store that never answers must not hold up every later save (home safe among them). */
const WAIT_MS = 2_000;

/** Runs `fn` after the ones before it for the same key of the same store, so a read and its write are not mixed with another's. */
export function inTurn<T>(kv: Kv, key: string, fn: () => Promise<T>): Promise<T> {
  let line = lines.get(kv);
  if (!line) lines.set(kv, (line = new Map()));
  const before = line.get(key);
  const next = before ? settledOrLate(before).then(fn) : fn();
  line.set(key, next);
  return next;
}

/** For a read: waits for the writes already asked for, so a screen opened right after a save sees it. Takes no turn itself. */
export async function afterTurns(kv: Kv, key: string): Promise<void> {
  const before = lines.get(kv)?.get(key);
  if (before) await settledOrLate(before);
}

function settledOrLate(p: Promise<unknown>): Promise<void> {
  return new Promise((go) => {
    const t = setTimeout(go, WAIT_MS);
    const on = () => {
      clearTimeout(t);
      go();
    };
    p.then(on, on);
  });
}

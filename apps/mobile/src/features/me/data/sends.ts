/**
 * Show a tap at once, then send it (M8-06). What the person asked for is held here until the server has answered; the
 * screen draws it over what was last read. If the server says no, it is dropped, the screen shows what is really saved,
 * and `fail` says it wasn't saved. Sends of one queue go one after another, in the order tapped, so an older answer never
 * lands after a newer one. Nothing is sent once somebody else is signed in.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useShell } from "@/src/shell/Shell";

/** How long a send may take before the screen says it is still on its way (as the plan screens do). */
export const SLOW_MS = 3000;
export const STILL_SENDING = "Still sending…";

export type SendOptions<A> = {
  /** Sends that must not overtake each other share a queue. Default: each field its own. */
  queue?: string;
  /** The server saved it: put its answer into what was read. */
  ok?: (answer: A) => void;
  /** The server did not, and nothing newer is waiting for this field. */
  fail?: (e: unknown) => void;
};

export function useSends<V = boolean>(scope = "") {
  const { session } = useShell();
  const [held, setHeld] = useState<{ scope: string; wanted: ReadonlyMap<string, V> }>(() => ({ scope, wanted: new Map() }));
  // Another account or another thing: what was asked for before is not drawn over it.
  if (held.scope !== scope) setHeld({ scope, wanted: new Map() });
  const [slow, setSlow] = useState(false);
  const latest = useRef(new Map<string, number>());
  const queues = useRef(new Map<string, Promise<void>>());
  const count = useRef(0);
  const change = useCallback((of: string, f: (m: Map<string, V>) => void) => setHeld((h) => {
    if (h.scope !== of) return h;
    const wanted = new Map(h.wanted);
    f(wanted);
    return { scope: of, wanted };
  }), []);

  const send = useCallback(<A,>(field: string, value: V, run: () => Promise<A>, o: SendOptions<A> = {}) => {
    const n = ++count.current;
    const at = `${scope}:${field}`;
    const who = session.accountId();
    latest.current.set(at, n);
    change(scope, (m) => m.set(field, value));
    const settle = () => {
      if (latest.current.get(at) !== n) return;
      latest.current.delete(at);
      change(scope, (m) => m.delete(field));
    };
    const go = async () => {
      if (session.accountId() !== who) return settle();
      try {
        const answer = await run();
        o.ok?.(answer);
      } catch (e) {
        if (latest.current.get(at) === n && session.accountId() === who) o.fail?.(e);
      }
      settle();
    };
    const queue = `${scope}:${o.queue ?? field}`;
    const before = queues.current.get(queue);
    // The first of a queue goes out in the tap itself.
    const next = (before ? before.then(go) : go()).finally(() => {
      if (queues.current.get(queue) === next) queues.current.delete(queue);
    });
    queues.current.set(queue, next);
    return next;
  }, [scope, session, change]);

  const wanted = held.scope === scope ? held.wanted : new Map<string, V>();
  const pending = wanted.size > 0;
  useEffect(() => {
    if (!pending) return undefined;
    const t = setTimeout(() => setSlow(true), SLOW_MS);
    return () => {
      clearTimeout(t);
      setSlow(false);
    };
  }, [pending]);
  return { wanted, send, pending, slow: pending && slow };
}

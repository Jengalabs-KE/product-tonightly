/**
 * The host's guests: read, and decided on. A tap shows at once and is taken back with a word when it fails. The
 * server says who is on the list; an answer read before a tap never overwrites what came after it.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { ApiCallError } from "@tonightly/contracts";
import { isNetworkError, messageFor } from "@/src/shell/api";
import { useApi } from "@/src/shell/Shell";
import { say } from "../../plan/ui/say";
import { changedText, guestName, inOrder, standingOf, type Guest, type Standing } from "./guests";

export interface Guests {
  /** Null until the first answer. */
  guests: Guest[] | null;
  /** The first read failed. */
  failed: string | null;
  /** Guests whose tap is on its way. */
  busy: ReadonlySet<string>;
  /** A word under a guest. */
  notes: Readonly<Record<string, string>>;
  /** A word about somebody who is no longer on the list. */
  gone: string | null;
  load: () => Promise<Guest[] | null>;
  decide: (g: Guest, accept: boolean) => Promise<void>;
}

export function useGuests(planId: string | null, onDecided: () => void): Guests {
  const api = useApi();
  const [guests, setGuests] = useState<Guest[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [gone, setGone] = useState<string | null>(null);
  const order = useRef<string[]>([]);
  const pending = useRef(new Set<string>());
  /** Goes up with every tap and every read, so an older read is dropped. */
  const turn = useRef(0);
  const alive = useRef(true);
  /** How each guest stands on screen. */
  const shown = useRef(new Map<string, Standing>());
  useEffect(() => { shown.current = new Map((guests ?? []).map((g) => [g.userId, standingOf(g)])); }, [guests]);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  const load = useCallback(async (): Promise<Guest[] | null> => {
    if (!planId || pending.current.size) return null;
    const mine = ++turn.current;
    try {
      const r = await api.call("listPartyGuests", { params: { planId } });
      if (!alive.current || mine !== turn.current) return null;
      order.current = inOrder(r.guests, order.current);
      const at = new Map(r.guests.map((g) => [g.userId, g]));
      // A word about how a guest stood goes once they stand differently.
      const was = shown.current;
      setNotes((n) => Object.fromEntries(Object.entries(n).filter(([id]) => at.has(id) && was.get(id) === standingOf(at.get(id)!))));
      const list = order.current.map((id) => at.get(id)!);
      setGuests(list);
      setFailed(null);
      return list;
    } catch (e) {
      if (alive.current && mine === turn.current) setFailed(messageFor(e));
      return null;
    }
  }, [api, planId]);

  const note = (id: string, text: string | null) => setNotes(({ [id]: _old, ...rest }) => (text ? { ...rest, [id]: text } : rest));
  const put = (g: Guest) => setGuests((l) => l && l.map((x) => (x.userId === g.userId ? g : x)));

  const decide = async (g: Guest, accept: boolean) => {
    if (!planId || pending.current.has(g.userId)) return;
    const id = g.userId;
    const name = guestName(g);
    const mark = (on: boolean) => {
      if (on) pending.current.add(id);
      else pending.current.delete(id);
      setBusy(new Set(pending.current));
    };
    turn.current++;
    mark(true);
    note(id, null);
    setGone(null);
    put({ ...g, accepted: accept, declined: !accept });
    try {
      const now = await api.call("decidePartyGuest", { params: { planId, userId: id }, body: { accept, was: standingOf(g) } });
      if (!alive.current) return;
      mark(false);
      put(now);
      const changed = changedText(g, now);
      note(id, changed);
      say(changed ?? (accept ? `${name} is on the list.` : g.answer === "cant" ? `${name} is off the list.` : `${name} is told not this time.`));
      onDecided();
    } catch (e) {
      if (!alive.current) return;
      mark(false);
      put(g);
      // No answer is not a no: the server may have taken it. Read the list, and speak only if it did not.
      const words = isNetworkError(e) ? `That didn't go through for ${name}. ${messageFor(e)}` : `${name}: ${messageFor(e)}`;
      note(id, words);
      const list = await load();
      if (!alive.current) return;
      const now = list?.find((x) => x.userId === id);
      if (list && !now) {
        note(id, null);
        const left = `${name} is no longer on the guest list.`;
        setGone(left);
        say(left);
      } else {
        const took = now && isNetworkError(e) && standingOf(now) === (accept ? "let_in" : "refused");
        note(id, took ? null : words);
        if (!took) say(words);
      }
      if ((e as ApiCallError).status === 409 || list) onDecided();
    }
  };

  return { guests, failed, busy, notes, gone, load, decide };
}

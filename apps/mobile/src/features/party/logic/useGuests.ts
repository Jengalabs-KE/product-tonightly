/**
 * The host's guests: read, and decided on. A tap shows at once and is taken back with a word when it fails. The
 * server says who is on the list; an answer read before a tap never overwrites what came after it.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { ApiCallError } from "@tonightly/contracts";
import { isNetworkError, messageFor } from "@/src/shell/api";
import { useApi } from "@/src/shell/Shell";
import { say } from "../../plan/ui/say";
import { afterNo, changedText, GET_A_NOTICE, guestName, inOrder, LATER, standingOf, type Guest, type Standing } from "./guests";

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
  /** Taps that failed and are not settled: only the next list says whether the server took them. */
  const lost = useRef(new Map<string, { name: string; words: string; accept: boolean; unanswered: boolean; said: boolean }>());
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

  const note = useCallback((id: string, text: string | null) => setNotes(({ [id]: _old, ...rest }) => (text ? { ...rest, [id]: text } : rest)), []);

  /** What became of the taps that failed, by the list just read. A word of failure only if the server did not take it. */
  const settle = useCallback((list: readonly Guest[]) => {
    for (const [id, l] of lost.current) {
      const now = list.find((x) => x.userId === id);
      if (!now) {
        const left = `${l.name} is no longer on the guest list.`;
        note(id, null);
        setGone(left);
        say(left);
        continue;
      }
      const took = l.unanswered && standingOf(now) === (l.accept ? "let_in" : "refused");
      const words = took ? (l.accept ? null : afterNo(now)) : l.words;
      note(id, words);
      if (words && (took || !l.said)) say(words);
    }
    lost.current.clear();
  }, [note]);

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
      settle(list);
      return list;
    } catch (e) {
      if (alive.current && mine === turn.current) setFailed(messageFor(e));
      return null;
    }
  }, [api, planId, settle]);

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
    lost.current.delete(id);
    note(id, null);
    setGone(null);
    put({ ...g, accepted: accept, declined: !accept });
    try {
      const now = await api.call("decidePartyGuest", { params: { planId, userId: id }, body: { accept, was: standingOf(g) } });
      if (!alive.current) return;
      mark(false);
      put(now);
      const changed = changedText(g, now);
      const no = accept || now.answer === "cant" ? null : (afterNo(now) ?? `${GET_A_NOTICE} ${LATER}`);
      note(id, [changed, accept ? null : afterNo(now)].filter(Boolean).join(" ") || null);
      say([changed ?? (accept ? `${name} is on the list.` : now.answer === "cant" ? `${name} is off the list.` : `You said not this time to ${name}.`), no].filter(Boolean).join(" "));
      onDecided();
      // Another tap failed while this one was on its way: now the list can say what became of it.
      if (lost.current.size) void load();
    } catch (e) {
      if (!alive.current) return;
      mark(false);
      put(g);
      // No answer is not a no: the server may have taken it. Read the list, and speak only if it did not. While
      // another tap is on its way there is no reading: the last one back does it.
      const unanswered = isNetworkError(e);
      const words = unanswered ? `That didn't go through for ${name}. ${messageFor(e)}` : `${name}: ${messageFor(e)}`;
      note(id, words);
      lost.current.set(id, { name, words, accept, unanswered, said: false });
      const list = await load();
      if (!alive.current) return;
      const open = pending.current.size ? undefined : lost.current.get(id);
      if (open && !open.said) {
        open.said = true;
        say(words);
      }
      if ((e as ApiCallError).status === 409 || list) onDecided();
    }
  };

  return { guests, failed, busy, notes, gone, load, decide };
}

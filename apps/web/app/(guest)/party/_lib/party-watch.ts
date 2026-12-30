/**
 * Keeps a guest's open party page true. The address of a private home is on it, so it may show only what
 * the server said a moment ago.
 *
 * - Read again every 10 s while the page is seen, and at once when the person comes back to it.
 * - Called off, or over with nothing of the address on the page: about once a minute is enough.
 * - What the server no longer gives goes with that answer: called off, taken off the list, blocked.
 * - No answer for a minute (no connection, our side down): the address goes until the server gives it again.
 * - Left for another page: the address goes first, so the browser's back view holds none.
 * - Only the newest reading counts, so a late answer never puts an old address back.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { clearSession, readSession } from "../../_lib/store";
import { errorText, isApiError } from "../../_lib/errors";
import { partyCalls, type GuestCall, type PartyView, type RsvpInput } from "./guest";

export const POLL_MS = 10_000;
/** How long an answer of the server may stand without a newer one. */
export const TRUSTED_MS = 60_000;
/** After an answer that will hardly change (`restOf`): how long the ticks of POLL_MS pass by. */
export const REST_MS = { cancelled: 55_000, over: 35_000 };
/** A reading or an RSVP with no answer by then is taken as not answered. */
export const ANSWER_MS = 15_000;

export type Phase = { kind: "signin" } | { kind: "loading" } | { kind: "ready"; view: PartyView; who: string } | { kind: "gone" } | { kind: "error"; text: string };
/** Whether what is shown can be trusted. "retrying" is "no" after a tap on Try again. */
export type Sure = "yes" | "checking" | "no" | "retrying";
type At = { phase: Phase; sure: Sure; party: PartyView["party"] | null };

/** Someone signed in to Plansy itself in this browser, not on this link (HostLook.tsx). */
export type MainSignIn = { id: () => string | null; view: () => Promise<PartyView> };

/** The view with nothing in it that only a guest who was let in may know. */
export const withoutAddress = (v: PartyView): PartyView => ({ ...v, address: null, venue: null, whoIsGoing: null });

/** What a failed reading means: signed out, no such party for this person, refused, or no answer at all. */
export function meaningOf(e: unknown): "signed-out" | "gone" | "refused" | "no-answer" {
  if ((e as Error | null)?.name === "WrongPartyError") return "refused";
  if (!isApiError(e)) return "no-answer";
  if (e.status === 401 || e.code === "unauthorised" || e.code === "session_ended") return "signed-out";
  if (e.status === 404 || e.status === 410) return "gone";
  return e.status >= 400 && e.status < 500 && ![408, 409, 425, 429].includes(e.status) ? "refused" : "no-answer";
}

/** The work's answer, or an error when it takes too long. */
export function inTime<T>(work: Promise<T>): Promise<T> {
  let t: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, no) => { t = setTimeout(() => no(new Error("No answer in time.")), ANSWER_MS); });
  return Promise.race([work, late]).finally(() => clearTimeout(t));
}

/**
 * A party that is called off or over does not come back, so it needs few readings. Never less often while a guest is
 * given the address. Over: soon enough for a second try before the minute of TRUSTED_MS is out.
 */
export function restOf(v: PartyView): number {
  if (v.party.status === "cancelled") return REST_MS.cancelled;
  const given = v.role !== "host" && (v.address || v.venue || v.whoIsGoing);
  return v.party.status === "over" && !given ? REST_MS.over : 0;
}

const seen = () => document.visibilityState === "visible";
const isFresh = (at: number) => { const age = Date.now() - at; return age >= 0 && age < TRUSTED_MS; };

export function usePartyWatch(planId: string, code: string) {
  const [at, setAt] = useState<At>({ phase: { kind: "signin" }, sure: "yes", party: null });
  /** Somebody is signed in here, so there is something to read. */
  const open = useRef(false);
  const who = useRef<string | null>(null);
  const main = useRef<MainSignIn | null>(null);
  /** The newest reading or RSVP. An answer to any other is dropped. */
  const newest = useRef(0);
  const reading = useRef(0);
  const sending = useRef(false);
  /** Asked to read while an RSVP was on its way: read when it is done. */
  const readAfter = useRef(false);
  /** When the last answer shown was asked for. */
  const askedAt = useRef(0);
  /** How long after `askedAt` nothing is read on a tick. */
  const rest = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const whoNow = () => (main.current ? main.current.id() : (readSession()?.userId ?? null));

  const hide = useCallback((sure: Sure) => {
    clearTimeout(timer.current);
    askedAt.current = 0;
    setAt((s) => (s.phase.kind === "ready" ? { ...s, sure, phase: { ...s.phase, view: withoutAddress(s.phase.view) } } : s));
  }, []);

  const show = useCallback((view: PartyView, id: string, asked: number) => {
    askedAt.current = asked;
    rest.current = restOf(view);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => hide(seen() ? "no" : "checking"), asked + TRUSTED_MS - Date.now());
    setAt({ phase: { kind: "ready", view, who: id }, sure: "yes", party: view.party });
  }, [hide]);

  /** Nobody is signed in any more: nothing of theirs stays on the page. */
  const leave = useCallback(() => {
    open.current = false;
    newest.current++;
    who.current = null;
    main.current = null;
    clearTimeout(timer.current);
    setAt((s) => ({ ...s, phase: { kind: "signin" }, sure: "yes" }));
  }, []);

  const calls = useCallback(async () => {
    const { call } = await import("../../_lib/api");
    return partyCalls(call as GuestCall, { planId, code });
  }, [planId, code]);

  const read = useCallback(async (now = false) => {
    if (!open.current) return;
    if (sending.current) { readAfter.current ||= now; return; }
    if (reading.current && !now) return;
    const id = whoNow();
    if (!id) return leave();
    const other = who.current !== null && who.current !== id;
    who.current = id;
    const n = (reading.current = ++newest.current);
    const asked = Date.now();
    // Somebody else signed in, in another tab: this page is theirs now.
    if (other) {
      clearTimeout(timer.current);
      askedAt.current = 0; // the last answer was not about them
      setAt((s) => ({ ...s, phase: { kind: "loading" }, sure: "yes" }));
    }
    try {
      const mine = main.current;
      const view = await inTime((async () => {
        if (mine) return mine.view();
        if (other) await (await import("../../_lib/api")).refreshAccess();
        return (await calls()).view();
      })());
      if (n !== newest.current) return;
      if (whoNow() !== id) { reading.current = 0; return void read(true); }
      if (!isFresh(asked)) throw new Error("Answered too late.");
      show(view, id, asked);
    } catch (e) {
      if (n !== newest.current) return;
      const m = meaningOf(e);
      if (m === "signed-out") {
        if (!main.current) clearSession();
        return leave();
      }
      if (m !== "no-answer") {
        clearTimeout(timer.current);
        askedAt.current = 0; // nothing of the last answer stands any more
        setAt((s) => ({ ...s, sure: "yes", phase: m === "gone" ? { kind: "gone" } : { kind: "error", text: errorText(e) } }));
      } else if (!isFresh(askedAt.current)) {
        hide("no");
        setAt((s) => (s.phase.kind === "loading" ? { ...s, phase: { kind: "error", text: errorText(e) } } : s));
      }
    } finally {
      if (reading.current === n) reading.current = 0;
    }
  }, [calls, hide, leave, show]);

  /** Somebody signed in, here or before. `as`: with the main sign-in of this browser. */
  const start = useCallback((as: MainSignIn | null = null) => {
    main.current = as;
    who.current = null;
    open.current = true;
    askedAt.current = 0;
    setAt((s) => ({ ...s, phase: { kind: "loading" }, sure: "yes" }));
    return read(true);
  }, [read]);

  const tryAgain = useCallback(() => {
    setAt((s) => (s.phase.kind === "error" ? { ...s, phase: { kind: "loading" } } : { ...s, sure: s.sure === "yes" ? "yes" : "retrying" }));
    void read(true);
  }, [read]);

  /** Sends the RSVP. The readings wait for it, so none that began before shows the answer before it. */
  const send = useCallback(async (input: RsvpInput) => {
    const id = who.current;
    if (!id) throw new Error("Signed out.");
    sending.current = true;
    const n = ++newest.current;
    const asked = Date.now();
    try {
      const view = await inTime(calls().then((c) => c.rsvp(input)));
      if (n !== newest.current || !open.current) return;
      show(view, id, asked);
      // The person was away meanwhile, or somebody else is signed in: the answer may be old, so ask again first.
      if (readAfter.current || !isFresh(asked) || whoNow() !== id) {
        readAfter.current = true;
        hide("checking");
      }
    } catch (e) {
      readAfter.current = true; // refused: show what is true now
      throw e;
    } finally {
      sending.current = false;
      if (readAfter.current) {
        readAfter.current = false;
        void read(true);
      }
    }
  }, [calls, hide, read, show]);

  useEffect(() => {
    const back = () => {
      if (!open.current || !seen()) return;
      // Before the page is drawn: an old address is not shown while the server is asked.
      if (!isFresh(askedAt.current)) flushSync(() => hide("checking"));
      void read(true);
    };
    const away = () => {
      if (!open.current) return;
      if (sending.current) readAfter.current = true;
      else {
        newest.current++;
        reading.current = 0;
      }
      flushSync(() => hide("checking"));
    };
    const shown = (e: PageTransitionEvent) => { if (e.persisted) back(); };
    const stored = () => { if (open.current && whoNow() !== who.current) void read(true); };
    const resting = () => { const age = Date.now() - askedAt.current; return age >= 0 && age < rest.current; };
    const t = setInterval(() => { if (seen() && !resting()) void read(); }, POLL_MS);
    document.addEventListener("visibilitychange", back);
    window.addEventListener("online", back);
    window.addEventListener("pageshow", shown);
    window.addEventListener("pagehide", away);
    window.addEventListener("storage", stored);
    return () => {
      clearInterval(t);
      clearTimeout(timer.current);
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("online", back);
      window.removeEventListener("pageshow", shown);
      window.removeEventListener("pagehide", away);
      window.removeEventListener("storage", stored);
    };
  }, [hide, read]);

  return { ...at, start, send, tryAgain, leave };
}

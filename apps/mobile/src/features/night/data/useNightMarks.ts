/**
 * Who is here and who got home safe, from the night routes (`getNight`, `nightHere`). Words and times
 * only: no location is sent or kept.
 *
 * - `view` is `undefined` while loading, `null` when the plan isn't decided yet (the route says so with
 *   a conflict) or there is nothing to show, and the answer otherwise.
 * - `imHere()` sends the route call once per tap: a second tap while one is on its way does nothing.
 *   If the call fails, `hereError` says so and the same button tries again. A send in flight, or one
 *   that failed, is remembered for the account and plan while the app runs, so a person who left the
 *   screen reads it when they come back.
 * - An answer to something the person sent is newer than a read that started before it: the late
 *   read is dropped, so it never takes a mark away.
 */
import { ApiCallError, type NightAskResult, type NightView } from "@tonightly/contracts";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { messageFor } from "@/src/shell/api";
import { useApi, useSession } from "@/src/shell/Shell";

export interface UseNightMarks {
  view: NightView | null | undefined;
  /** Reading the marks failed (offline, or Plansy can't be reached). */
  error: boolean;
  hereBusy: boolean;
  hereError: string | null;
  /** True when the server has it, false when it failed (see `hereError`), null when one is already on its way. */
  imHere(): Promise<boolean | null>;
  /** "Home safe?" to the crew (T42). Null when it failed (see `askError`) or one is already on its way. */
  askCrew(): Promise<NightAskResult | null>;
  askBusy: boolean;
  askError: string | null;
  reload(): void;
}

/** The client sets no time limit of its own. After this long, "Sending" gives way to plain words and the button. */
export const HERE_WAIT_MS = 30_000;

/** What has been sent for one account's plan. Kept in memory only. */
interface Sent {
  hereBusy: boolean;
  hereError: string | null;
  /** Counts the answers to sends; `latest` is the newest one. */
  answers: number;
  latest: NightView | null;
  /** Counts the "We're here" sends, so an old one that ends late says nothing about a newer one. */
  tries: number;
}

const NOTHING_SENT: Sent = { hereBusy: false, hereError: null, answers: 0, latest: null, tries: 0 };
const sent = new Map<string, Sent>();
const listeners = new Set<() => void>();
const sentFor = (key: string) => sent.get(key) ?? NOTHING_SENT;
function note(key: string, change: Partial<Sent>) {
  sent.set(key, { ...sentFor(key), ...change });
  listeners.forEach((l) => l());
}
const listen = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
/** Forgets every send (tests: made-up plan ids repeat). */
export const forgetNightSends = () => sent.clear();
const answered = (key: string, view: NightView, change: Partial<Sent> = {}) => note(key, { ...change, latest: view, answers: sentFor(key).answers + 1 });

function hereWords(e: unknown): string {
  const lost = e instanceof ApiCallError && e.code === "network";
  return `"We're here" ${lost ? "didn't reach Plansy" : "wasn't saved"}, so your crew can't see it. ${messageFor(e)}`;
}

export function useNightMarks(planId: string, enabled: boolean): UseNightMarks {
  const api = useApi();
  const [view, setView] = useState<NightView | null | undefined>(undefined);
  const [error, setError] = useState(false);
  const [n, setN] = useState(0);
  const session = useSession();
  const key = `${session.status === "signedIn" ? session.user.id : ""}:${planId}`;
  const { hereBusy, hereError } = useSyncExternalStore(listen, () => sentFor(key), () => sentFor(key));
  // Answers to sends that arrive while this screen is open are shown; older ones are read afresh.
  useEffect(() => {
    let seen = sentFor(key).answers;
    return listen(() => {
      const { answers, latest } = sentFor(key);
      if (answers === seen || !latest) return;
      seen = answers;
      setView(latest);
      setError(false);
    });
  }, [key]);
  const [askBusy, setAskBusy] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const asking = useRef(false);

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const before = sentFor(key).answers;
    // True when a send was answered after this read started: its answer is the newer one.
    const late = () => sentFor(key).answers !== before;
    api
      .call("getNight", { params: { planId } })
      .then((v) => {
        if (!live || late()) return;
        setView(v);
        setError(false);
        // The server has the mark after all (the answer to the send was lost, or another phone sent it).
        if (v.me.hereAt && sentFor(key).hereError) note(key, { hereError: null });
      })
      .catch((e: unknown) => {
        if (!live || late()) return;
        // "Not decided yet" is an answer, not a failure.
        if (e instanceof ApiCallError && e.status === 409) {
          setView(null);
          setError(false);
        } else setError(true);
      });
    return () => {
      live = false;
    };
  }, [api, planId, enabled, n, key]);

  const imHere = useCallback(async () => {
    if (sentFor(key).hereBusy) return null;
    const mine = sentFor(key).tries + 1;
    note(key, { hereBusy: true, hereError: null, tries: mine });
    const newest = () => sentFor(key).tries === mine;
    const call = api.call("nightHere", { params: { planId } });
    // A mark the server has counts whenever its answer comes.
    const done = call.then(
      (v) => {
        answered(key, v, { hereBusy: false, hereError: null });
        return true;
      },
      (e: unknown) => {
        if (newest()) note(key, { hereBusy: false, hereError: hereWords(e) });
        return false;
      },
    );
    let timer: ReturnType<typeof setTimeout> | undefined;
    const waited = new Promise<false>((resolve) => {
      timer = setTimeout(() => {
        if (newest()) note(key, { hereBusy: false, hereError: `"We're here" hasn't reached Plansy yet, so your crew can't see it. Check your connection and try again.` });
        resolve(false);
      }, HERE_WAIT_MS);
    });
    try {
      return await Promise.race([done, waited]);
    } finally {
      clearTimeout(timer);
    }
  }, [api, planId, key]);

  /** "Home safe?" to the crew (T42): one route call per tap; the server keeps the 30-minute limit. */
  const askCrew = useCallback(async (): Promise<NightAskResult | null> => {
    if (asking.current) return null;
    asking.current = true;
    setAskBusy(true);
    setAskError(null);
    try {
      const r = await api.call("nightAskHomeSafe", { params: { planId } });
      answered(key, r.night);
      return r;
    } catch (e) {
      setAskError(messageFor(e));
      return null;
    } finally {
      asking.current = false;
      setAskBusy(false);
    }
  }, [api, planId, key]);

  return { view, error, hereBusy, hereError, imHere, askBusy, askError, askCrew, reload: () => setN((x) => x + 1) };
}

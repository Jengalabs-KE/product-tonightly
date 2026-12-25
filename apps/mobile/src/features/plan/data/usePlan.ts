/**
 * One Plan's shared data for the Plan screens: the Plan, pitches, my own votes, live totals, time
 * answers and the result. Every call goes through packages/contracts.
 *
 * - Live totals: Realtime when configured (realtime.ts); otherwise, or while the socket is down,
 *   `planTotals` every 15 seconds while the app is open (60 seconds as a safety net when live).
 * - Offline: the last copy stays on screen (kept in memory for this run of the app), votes queue in
 *   the outbox and send when the phone is back online.
 * - Private needs are never part of this bundle: only the needs sheet reads them, for their owner.
 */
import { type Client } from "@tonightly/contracts";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { messageFor } from "@/src/shell/api";
import { useOffline } from "@/src/shell/OfflineBanner";
import { useSession, useShell } from "@/src/shell/Shell";
import type { Kv } from "@/src/shell/kv";
import { forgetWithPerson } from "@/src/shell/personMemory";
import { signedInAs } from "@/src/shell/session";
import { voteMap, type AppVote } from "../logic/huddle";
import { isDecided } from "../logic/rules";
import type { AvailabilityList, Pitch, Plan, PlanStatus, Result, Totals } from "../logic/types";
import { flushOutbox, isNetwork, readOutbox, sendVote, VOTE_TIMEOUT_MS, withTimeout } from "./outbox";
import { readTotalsEvent, realtimeConfig, subscribePlan, type RealtimeConfig } from "./realtime";
import { onReread, onTold, reread, tell, toldLine, untell } from "./told";

export interface PlanBundle {
  plan: Plan;
  pitches: Pitch[];
  /** My votes as the app shows them, queued ones included. */
  votes: Map<string, AppVote>;
  totals: Totals | null;
  availability: AvailabilityList | null;
  result: Result | null;
  at: number;
}

const PLAN_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The last copy of each Plan, per account, for this run of the app (screens share it). */
const memory = new Map<string, PlanBundle>();
const memKey = (userId: string, planId: string) => `${userId}:${planId}`;

export function forgetPlanMemory(): void {
  memory.clear();
}
forgetWithPerson(forgetPlanMemory);

export async function loadBundle(api: Client, kv: Kv, userId: string, planId: string): Promise<PlanBundle> {
  const params = { planId };
  const [{ plan }, { pitches }, { votes }, totals, availability] = await Promise.all([
    api.call("getPlan", { params }),
    api.call("listPitches", { params }),
    api.call("myVotes", { params }),
    api.call("planTotals", { params }).then((r) => r.totals).catch(() => null),
    api.call("listAvailability", { params }).catch(() => null),
  ]);
  const result = isDecided(plan.status) ? await api.call("getResult", { params }).then((r) => r.result).catch(() => null) : null;
  const shown = voteMap(votes);
  const box = await readOutbox(kv, userId, planId);
  for (const [pitchId, q] of Object.entries(box)) {
    if (q.value) shown.set(pitchId, q.value);
    else shown.delete(pitchId);
  }
  return { plan, pitches, votes: shown, totals, availability, result, at: Date.now() };
}

export type VoteOutcome = { ok: true; queued: boolean } | { ok: false; message: string };

/** What the server said to a change. `here`: the page that asked is still open, so it shows the reason itself. */
export type AskOutcome<T> = { ok: true; value: T } | { ok: false; message: string; here: boolean };

export interface AskOptions {
  /** Which change it is: a new try replaces what the last one left to say. */
  about: string;
  /** What did not happen, for a page opened later ("Your time answer wasn't saved."). */
  lost: string;
  /** The page says "still on its way" by itself, so no limit is needed. */
  noLimit?: boolean;
  /** The server said yes after the limit: take back `message`. The plan is read again too. */
  onLate?: (message: string) => void;
}

export interface UsePlan {
  data: PlanBundle | null;
  loading: boolean;
  error: string | null;
  notFound: boolean;
  /** Realtime is joined. */
  live: boolean;
  offline: boolean;
  /** Votes waiting for the internet. */
  queued: number;
  /** A line to show: a queued vote that could not be saved, or a change refused after its page was left. */
  note: string | null;
  clearNote(): void;
  refresh(): Promise<void>;
  /** Reads the plan again, and waits for it no longer than for a vote. */
  settle(): Promise<void>;
  /** Sends one change, with the limit votes have. A refusal is never lost, also when the page has gone. */
  ask<T>(o: AskOptions, send: () => Promise<T>): Promise<AskOutcome<T>>;
  /** Sends queued votes now (before a lock). Resolves with how many still wait. */
  flush(): Promise<number>;
  vote(pitchId: string, value: AppVote | null, via?: "list" | "swipe"): Promise<VoteOutcome>;
  /** Replace parts of the bundle after a successful change (no extra round trip). */
  patch(fn: (b: PlanBundle) => PlanBundle): void;
  myId: string | null;
}

export function usePlan(planId: string, opts: { realtime?: RealtimeConfig | null; pollMs?: number } = {}): UsePlan {
  const { api, kv, session } = useShell();
  const s = useSession();
  const myId = s.status === "signedIn" ? s.user.id : null;
  const offline = useOffline();
  const k = myId ? memKey(myId, planId) : null;
  const [data, setData] = useState<PlanBundle | null>(() => (k ? memory.get(k) ?? null : null));
  const [loading, setLoading] = useState(!data);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [live, setLive] = useState(false);
  const [queued, setQueued] = useState(0);
  const note = useSyncExternalStore(onTold, () => toldLine(k), () => null);
  const status = useRef<PlanStatus | null>(data?.plan.status ?? null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const store = useCallback(
    (b: PlanBundle) => {
      if (!k || !alive.current) return;
      memory.set(k, b);
      status.current = b.plan.status;
      setData(b);
    },
    [k],
  );

  const refresh = useCallback(async () => {
    if (!myId) return;
    // A link with a broken address is no plan of anyone's: said so, without asking.
    if (!PLAN_ID.test(planId)) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    try {
      const b = await loadBundle(api, kv, myId, planId);
      store(b);
      setError(null);
      setNotFound(false);
      setQueued(Object.keys(await readOutbox(kv, myId, planId)).length);
    } catch (e) {
      if (!alive.current) return;
      const code = (e as { code?: string }).code;
      if (code === "not_found" || code === "forbidden") setNotFound(true);
      // Offline with a copy on screen: keep it, the banner says why.
      if (!isNetwork(e) || !memory.has(k ?? "")) setError(messageFor(e));
    } finally {
      if (alive.current) setLoading(false);
    }
  }, [api, kv, myId, planId, store, k]);

  const flush = useCallback(async (): Promise<number> => {
    if (!myId) return 0;
    const r = await flushOutbox(api, kv, myId, planId, undefined, signedInAs(session, myId));
    if (r.dropped.length && signedInAs(session, myId)()) tell(memKey(myId, planId), "vote", `A vote made offline couldn't be saved: ${r.dropped[0]!.message}`);
    if (!alive.current) return r.left;
    setQueued(r.left);
    if (r.sent || r.dropped.length) await refresh();
    return r.left;
  }, [api, kv, session, myId, planId, refresh]);

  useEffect(() => (k ? onReread(k, () => void refresh()) : undefined), [k, refresh]);

  const settle = useCallback(() => withTimeout(refresh(), VOTE_TIMEOUT_MS).catch(() => undefined), [refresh]);

  const ask = useCallback(
    async <T>({ about, lost, noLimit, onLate }: AskOptions, send: () => Promise<T>): Promise<AskOutcome<T>> => {
      // An answer that waited its turn while someone else signed in is not theirs to send.
      if (!myId || !k || !signedInAs(session, myId)()) return { ok: false, message: "Sign in to change this plan.", here: alive.current };
      untell(k, about);
      const call = send();
      let spoken = false;
      void call.then(() => { spoken = true; }, () => { spoken = true; });
      try {
        const value = await (noLimit ? call : withTimeout(call, VOTE_TIMEOUT_MS));
        // The page has gone, so it can't draw this: the ones open now read it.
        if (!alive.current) reread(k);
        return { ok: true, value };
      } catch (e) {
        const message = messageFor(e);
        const line = `${lost} ${message}`;
        if (!spoken) {
          call.then(() => {
            // A yes after we said no: what was said no longer holds. A newer line about the same change stays.
            untell(k, about, line);
            onLate?.(message);
            reread(k);
          }, () => undefined);
        }
        const here = alive.current;
        if (!here && signedInAs(session, myId)()) tell(k, about, line);
        // Whatever was refused, the server has the truth.
        reread(k);
        return { ok: false, message, here };
      }
    },
    [session, myId, k],
  );

  // First load, and again when the account changes.
  useEffect(() => {
    const t = setTimeout(() => void refresh(), 0);
    return () => clearTimeout(t);
  }, [refresh]);

  // Back online: send what waited, then catch up.
  const wasOffline = useRef(offline);
  useEffect(() => {
    // With nothing on screen (the plan never loaded), read at once: not at the next poll.
    if (wasOffline.current && !offline) void flush().then(() => (k && memory.has(k) ? undefined : refresh()));
    wasOffline.current = offline;
  }, [offline, flush, refresh, k]);

  /** The totals as the API gives them to this person. A failed read keeps the ones on screen. */
  const askTotals = useCallback(async () => {
    const totals = await api.call("planTotals", { params: { planId } }).then((r) => r.totals).catch(() => null);
    const cur = k ? memory.get(k) : null;
    if (cur && totals) store({ ...cur, totals });
  }, [api, planId, k, store]);

  // Realtime totals and status.
  const rt = opts.realtime === undefined ? realtimeConfig() : opts.realtime;
  useEffect(() => {
    if (!rt || !myId) return;
    return subscribePlan(
      planId,
      {
        onTotals: (t) => {
          const read = readTotalsEvent(t, planId);
          if (read === "ask") void askTotals();
          else if (read) {
            const cur = k ? memory.get(k) : null;
            if (cur) store({ ...cur, totals: read });
          }
        },
        onStatus: (p) => {
          const st = (p as { status?: PlanStatus }).status;
          if (st && st !== status.current) void refresh();
        },
        onLive: setLive,
      },
      { config: rt, getToken: () => session.getAccessToken() },
    );
    // rt is read from the environment once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planId, myId, k, store, refresh, askTotals, session]);

  // Polling: the whole Plan every 15 s when not live (60 s when live), only while the app is open.
  useEffect(() => {
    if (!myId) return;
    const every = opts.pollMs ?? (live ? 60_000 : 15_000);
    const t = setInterval(() => {
      if (AppState.currentState !== "active" || offline) return;
      // A vote still waiting (server busy) must not stop the Plan itself from catching up.
      void (async () => {
        if (queued && (await flush()) < queued) return;
        await refresh();
      })();
    }, every);
    return () => clearInterval(t);
  }, [myId, live, offline, queued, refresh, flush, opts.pollMs]);

  const vote = useCallback(
    async (pitchId: string, value: AppVote | null, via: "list" | "swipe" = "list"): Promise<VoteOutcome> => {
      if (!myId || !k) return { ok: false, message: "Sign in to vote." };
      const before = memory.get(k);
      if (before) {
        const votes = new Map(before.votes);
        if (value) votes.set(pitchId, value);
        else votes.delete(pitchId);
        store({ ...before, votes });
      }
      const at = Date.now();
      const rev = before?.plan.loop?.iDecide?.rev;
      try {
        const r = await sendVote(api, kv, myId, planId, pitchId, { value, via, at, ...(rev === undefined ? {} : { rev }) }, undefined, signedInAs(session, myId));
        setQueued(r.left);
        if (r.status === "queued") {
          if (!offline) void flush();
          return { ok: true, queued: true };
        }
        if (!live) await askTotals();
        return { ok: true, queued: false };
      } catch (e) {
        // Undo only this place's vote; anything newer on screen stays.
        const cur = memory.get(k);
        if (cur) {
          const votes = new Map(cur.votes);
          const prev = before?.votes.get(pitchId);
          if (prev) votes.set(pitchId, prev);
          else votes.delete(pitchId);
          store({ ...cur, votes });
        }
        // A newer tap for the same place may have been undone with it: the server has the truth.
        void refresh();
        if (!alive.current && signedInAs(session, myId)()) tell(k, "vote", `Your vote wasn't saved. ${messageFor(e)}`);
        return { ok: false, message: messageFor(e) };
      }
    },
    [api, kv, session, myId, planId, k, store, live, offline, flush, refresh, askTotals],
  );

  const patch = useCallback(
    (fn: (b: PlanBundle) => PlanBundle) => {
      const cur = k ? memory.get(k) : null;
      if (cur) store(fn(cur));
    },
    [k, store],
  );

  return { data, loading, error, notFound, live, offline, queued, note, clearNote: () => { if (k) untell(k); }, refresh, settle, ask, flush, vote, patch, myId };
}

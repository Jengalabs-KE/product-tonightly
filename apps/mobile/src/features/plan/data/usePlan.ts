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
import { useFocusEffect } from "expo-router";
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
import { flushOutbox, isNetwork, readOutbox, sendVote, VOTE_TIMEOUT_MS, withTimeout, type QueuedVote } from "./outbox";
import { readTotalsEvent, realtimeConfig, subscribePlan, type RealtimeConfig } from "./realtime";
import { check, isNewest, linesSoFar, newTry, onReread, onTold, readAll, reread, tell, toldLine, untell } from "./told";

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
/** Numbers reads and saved changes in the order they set out: the read each copy came from, and the last saved change. */
let order = 0;
const copyAt = new Map<string, number>();
const savedAt = new Map<string, number>();
/** The newest read that said the plan is not this person's any more. */
const goneAt = new Map<string, number>();
/** How often one call reads the plan when changes keep being saved while it reads. */
const MAX_READS = 3;

export function forgetPlanMemory(): void {
  memory.clear();
  copyAt.clear();
  savedAt.clear();
  goneAt.clear();
}
forgetWithPerson(forgetPlanMemory);

/** The same day and times: time answers are about these, so held ones stand only while they have not moved. */
const timesOf = ({ planDate, proposedWindow: w, loop }: Plan) => [planDate, w?.start, w?.end, loop?.iDecide?.start, loop?.iDecide?.end].join();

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

/** `here`: this page shows the reason itself. Not when it has gone or is covered by another, or when a newer try of the same vote is on its way. */
export type VoteOutcome = { ok: true; queued: boolean } | { ok: false; message: string; here: boolean };

/**
 * What became of a change. No `value`: this try was refused or never answered, but the plan was read and holds the
 * change (an earlier try landed). `here`: as for a vote. `unsure`: the plan could not be read, so nobody knows.
 */
export type AskOutcome<T> = { ok: true; value: T | null } | { ok: false; message: string; unsure: string | null; here: boolean };

export interface AskOptions {
  /** Which change it is, with the person or the pitch where there are several: a new try replaces what the last one left to say. */
  about: string;
  /** What did not happen, for a page opened later ("Your time answer wasn't saved."). */
  lost: string;
  /** The same, when the plan could not be read to see it. */
  unsure: string;
  /** Does the plan hold the change? Nothing when this read does not say. */
  held(b: PlanBundle): boolean | undefined;
  /** Whether the page still has a place for the reason once it shows this read. */
  here?(b: PlanBundle): boolean;
  /** Sent when this has settled. The try counts from the tap. */
  after?: Promise<unknown>;
  /** The plan was read since the refusal and still lacks the change: the page's own reason can say so. */
  onKnown?(reason: string): void;
  /** The page says "still on its way" by itself, so no limit is needed. */
  noLimit?: boolean;
  /** The plan holds the change after all (a late yes): the page takes back the reason it showed. */
  onHeld?(): void;
}

/** " for <place>", when the place is known. */
const nameOfPitch = (b: PlanBundle | null | undefined, pitchId: string) => {
  const name = b?.pitches.find((p) => p.id === pitchId)?.target?.name;
  return name ? ` for ${name}` : "";
};

/** A vote as a change that can be told: one per place, so a vote for one never clears what is said about another. */
const voteOf = (pitchId: string, value: AppVote | null, b?: PlanBundle | null) => ({ to: nameOfPitch(b, pitchId), about: `vote:${pitchId}`, held: (b: PlanBundle) => (b.votes.get(pitchId) ?? null) === value });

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
  /** Reads the plan again. Nothing when it could not be read. */
  refresh(): Promise<PlanBundle | null>;
  /** Reads the plan again, and waits for it no longer than for a vote. */
  settle(): Promise<void>;
  /**
   * Sends one change, with the limit votes have. A refusal is never lost, also when the page has gone. It is told only
   * for the newest try, after a read of the plan, and only if the plan does not hold the change.
   */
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
  // A page under another one is not seen: what it has to say is kept for the page on top.
  const seen = useRef(true);
  useFocusEffect(useCallback(() => {
    seen.current = true;
    return () => {
      seen.current = false;
    };
  }, []));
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

  const refresh = useCallback(async (): Promise<PlanBundle | null> => {
    if (!myId || !k) return null;
    // A link with a broken address is no plan of anyone's: said so, without asking.
    if (!PLAN_ID.test(planId)) {
      setNotFound(true);
      setLoading(false);
      return null;
    }
    let since = 0, at = 0;
    try {
      let b: PlanBundle, held: PlanBundle | undefined;
      for (let reads = 1; ; reads++) {
        since = linesSoFar();
        at = ++order;
        b = await loadBundle(api, kv, myId, planId);
        held = memory.get(k);
        if (!held || (savedAt.get(k) ?? 0) <= at) break;
        // A change was saved after this read set out, so it may lack it: what is held is shown, and the plan read again.
        store(held);
        // Still being changed: the copy stays on the page, and a later read catches up. This one was read all the same,
        // so it says what became of a change.
        if (reads === MAX_READS) {
          check(k, b, since);
          return b;
        }
      }
      // A read that set out later has landed already: its copy stands.
      if (held && (copyAt.get(k) ?? 0) > at) {
        store(held);
        return held;
      }
      // Set out before a read that was refused: the plan is not theirs any more, whatever this one says.
      if (!held && (goneAt.get(k) ?? 0) > at) return null;
      // Only a page that is open keeps what it read.
      if (alive.current) copyAt.set(k, at);
      // A part that could not be read keeps what was held before.
      store({ ...b, totals: b.totals ?? held?.totals ?? null, availability: b.availability ?? (held && timesOf(held.plan) === timesOf(b.plan) ? held.availability : null) });
      check(k, b, since);
      setError(null);
      setNotFound(false);
      setQueued(Object.keys(await readOutbox(kv, myId, planId)).length);
      return b;
    } catch (e) {
      const code = (e as { code?: string }).code;
      const gone = code === "not_found" || code === "forbidden";
      // Not theirs any more: the copy goes, also when the page was left, unless a read that set out later brought it back.
      const drop = gone && (copyAt.get(k) ?? 0) < at;
      if (drop) {
        memory.delete(k);
        goneAt.set(k, Math.max(goneAt.get(k) ?? 0, at));
      }
      if (!alive.current) return null;
      if (gone) setNotFound(true);
      if (drop) setData(null);
      // Offline with a copy on screen: keep it, the banner says why.
      if (!isNetwork(e) || !memory.has(k)) setError(messageFor(e));
      return null;
    } finally {
      if (alive.current) setLoading(false);
    }
  }, [api, kv, myId, planId, store, k]);

  useEffect(() => (k ? onReread(k, refresh) : undefined), [k, refresh]);

  /** Every open page of the plan reads it again; with none open, it is read here. Waits no longer than for a vote. */
  const look = useCallback(async (): Promise<PlanBundle | null> => {
    if (!myId || !k || !signedInAs(session, myId)()) return null;
    const reads = reread(k);
    const all = await withTimeout(Promise.all(reads.length ? reads : [refresh()]), VOTE_TIMEOUT_MS).catch(() => []);
    return all.find((b) => b) ?? null;
  }, [session, myId, k, refresh]);

  const flush = useCallback(async (): Promise<number> => {
    if (!myId || !k) return 0;
    const dropped: Array<{ pitchId: string; v: QueuedVote; message: string }> = [];
    const r = await flushOutbox(api, kv, myId, planId, undefined, signedInAs(session, myId), (pitchId, v, message) => dropped.push({ pitchId, v, message }));
    if (alive.current) setQueued(r.left);
    // A vote that waited is saved now: a read that set out before must not take it off the page.
    if (r.sent && memory.has(k)) savedAt.set(k, ++order);
    if (!dropped.length) {
      if (alive.current && r.sent) await refresh();
      return r.left;
    }
    const now = await look();
    for (const { pitchId, v, message } of dropped) {
      const { about, held, to } = voteOf(pitchId, v.value, now ?? memory.get(k));
      if (!isNewest(k, about, v.at) || !signedInAs(session, myId)() || (now && held(now))) continue;
      tell(k, about, { lost: `A vote made offline${to} couldn't be saved.`, unsure: `We couldn't check if a vote made offline${to} was saved.`, reason: message, known: !!now, held });
    }
    return r.left;
  }, [api, kv, session, myId, planId, k, refresh, look]);

  const settle = useCallback(() => withTimeout(refresh(), VOTE_TIMEOUT_MS).then(() => undefined, () => undefined), [refresh]);

  const ask = useCallback(
    async <T>({ about, lost, unsure, held: holdsIt, here: fits, after, noLimit, onHeld, onKnown }: AskOptions, send: () => Promise<T>): Promise<AskOutcome<T>> => {
      const mine = () => !!myId && signedInAs(session, myId)();
      const stop = { ok: false as const, message: "Sign in to change this plan.", unsure: null, here: alive.current };
      if (!k || !mine()) return stop;
      const n = newTry(k, about);
      const newest = () => isNewest(k, about, n);
      if (after) await after.catch(() => undefined);
      // The plan held this already when the try was sent: that it still does proves nothing about a refused try.
      const cur = memory.get(k);
      const had = !!cur && holdsIt(cur) === true;
      const versioned = cur?.plan.loop?.iDecide?.rev !== undefined;
      // An answer that waited its turn while someone else signed in is not theirs to send.
      if (!mine()) return stop;
      // A newer try was made while this one waited its turn: that one is what the person wants.
      if (after && !newest()) return { ok: false, message: "", unsure: null, here: false };
      const call = send();
      let yes: { value: T } | null = null;
      let given = false;
      call.then((value) => {
        yes = { value };
        // A yes after we said no: what was said no longer holds. For an older try, the read says so.
        if (!given) return;
        if (newest()) untell(k, about);
        void look();
      }, () => undefined);
      try {
        const value = await (noLimit ? call : withTimeout(call, VOTE_TIMEOUT_MS));
        // The page has gone, so it can't draw this: the ones open now read it.
        if (!alive.current) reread(k);
        return { ok: true, value };
      } catch (e) {
        const reason = messageFor(e);
        // Whatever was refused, the server has the truth. With a newer try on its way there is nothing to wait for.
        const reading = look();
        const now = newest() ? await reading : null;
        const landed = yes as { value: T } | null;
        if (landed) return { ok: true, value: landed.value };
        // With no reply at all, only a plan with a version can have refused what it held already.
        const old = had && (versioned || !isNetwork(e));
        const held = old ? () => undefined : holdsIt;
        const holds = now ? held(now) : undefined;
        if (holds) return { ok: true, value: null };
        given = true;
        const here = alive.current && seen.current && newest() && (!now || !fits || fits(now));
        const known = holds === false || (old && !isNetwork(e));
        if (newest() && mine()) tell(k, about, { lost, unsure, reason, known, held, takeBack: here ? () => onHeld?.() : undefined, knownNow: here && onKnown ? () => onKnown(reason) : undefined });
        return { ok: false, message: reason, unsure: known ? null : unsure, here };
      }
    },
    [session, myId, k, look],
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

  /** A change the server has taken. */
  const save = useCallback(
    (fn: (b: PlanBundle) => PlanBundle) => {
      const cur = k ? memory.get(k) : null;
      if (!k || !cur) return;
      savedAt.set(k, ++order);
      const next = fn(cur);
      // Kept also when this page has gone: the ones open now show it.
      memory.set(k, next);
      store(next);
    },
    [k, store],
  );

  const vote = useCallback(
    async (pitchId: string, value: AppVote | null, via: "list" | "swipe" = "list"): Promise<VoteOutcome> => {
      if (!myId || !k) return { ok: false, message: "Sign in to vote.", here: true };
      const before = memory.get(k);
      if (before) {
        const votes = new Map(before.votes);
        if (value) votes.set(pitchId, value);
        else votes.delete(pitchId);
        store({ ...before, votes });
      }
      const { about, held, to } = voteOf(pitchId, value, before);
      // The number of this try is its time in the queue as well.
      const at = newTry(k, about);
      const newest = () => isNewest(k, about, at);
      const rev = before?.plan.loop?.iDecide?.rev;
      try {
        const r = await sendVote(api, kv, myId, planId, pitchId, { value, via, at, ...(rev === undefined ? {} : { rev }) }, undefined, signedInAs(session, myId));
        setQueued(r.left);
        if (r.status === "queued") {
          if (!offline) void flush();
          return { ok: true, queued: true };
        }
        // A saved change: a read that set out before it must not take it off the page.
        if (newest()) save((b) => {
          const votes = new Map(b.votes);
          if (value) votes.set(pitchId, value);
          else votes.delete(pitchId);
          return { ...b, votes };
        });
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
          // In the kept copy too: the page may have gone.
          memory.set(k, { ...cur, votes });
          store({ ...cur, votes });
        }
        const reason = messageFor(e);
        // A newer tap for the same place may have been undone with it: the server has the truth.
        const reading = look();
        const now = newest() ? await reading : null;
        if (now && held(now)) return { ok: true, queued: false };
        const line = { lost: `Your vote${to} wasn't saved.`, unsure: `We couldn't check if your vote${to} was saved.`, reason, known: !!now, held };
        // Once the plan is decided the vote page makes way for the result, which shows the kept line.
        const here = alive.current && seen.current && newest() && !(now && isDecided(now.plan.status));
        if (!here && newest() && signedInAs(session, myId)()) tell(k, about, line);
        return { ok: false, message: now ? reason : `${line.unsure} ${reason}`, here };
      }
    },
    [api, kv, session, myId, planId, k, store, save, live, offline, flush, look, askTotals],
  );

  return { data, loading, error, notFound, live, offline, queued, note, clearNote: () => { if (k) readAll(k); }, refresh, settle, ask, flush, vote, patch: save, myId };
}

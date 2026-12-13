"use client";
// Loads a Plan and everything the plan home shows, and keeps it fresh while the page is open.
// Live totals: polling every 15 s while the tab is visible (the Realtime channel is a follow-up,
// STATUS.md; polling keeps the page light and works behind any proxy). `updatedAt` and `offline`
// feed the live line (LiveLine.tsx, pb7).
import type { ResponseOf } from "@tonightly/contracts";
import { ApiCallError } from "@tonightly/contracts";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useSession } from "../session/SessionProvider";
import { isOpen, type Plan } from "./words";

export type Pitch = ResponseOf<"listPitches">["pitches"][number];
export type Totals = ResponseOf<"planTotals">["totals"];
export type Result = ResponseOf<"getResult">["result"];
export type MyVote = ResponseOf<"myVotes">["votes"][number];

export type PlanData = {
  plan: Plan;
  pitches: Pitch[];
  votes: Map<string, MyVote["value"]>;
  totals: Totals | null;
  result: Result | null;
  /** Goes up on every load, so parts that load their own data (time answers, chat) refresh too. */
  tick: number;
};

function subscribeOnline(cb: () => void): () => void {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

export function usePlan(planId: string) {
  const { api } = useSession();
  const [data, setData] = useState<PlanData | null>(null);
  const [error, setError] = useState<ApiCallError | Error | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const loading = useRef(false);
  const again = useRef(false);
  const ticks = useRef(0);

  const self = useRef<() => Promise<void>>(async () => undefined);
  const reload = useCallback(async (): Promise<void> => {
    // One load at a time; a reload asked for meanwhile (after a vote or a lock) runs straight after,
    // so an older answer never has the last word.
    if (loading.current) {
      again.current = true;
      return;
    }
    loading.current = true;
    again.current = false;
    try {
      const { plan } = await api.call("getPlan", { params: { planId } });
      const [p, v, t, r] = await Promise.all([
        api.call("listPitches", { params: { planId } }),
        api.call("myVotes", { params: { planId } }),
        api.call("planTotals", { params: { planId } }).catch(() => null),
        isOpen(plan.status) || plan.status === "cancelled" || plan.status === "expired" ? Promise.resolve(null) : api.call("getResult", { params: { planId } }).catch(() => null),
      ]);
      setData({
        plan,
        pitches: p.pitches.filter((x) => x.status === "active"),
        votes: new Map(v.votes.map((x) => [x.pitchId, x.value])),
        totals: t?.totals ?? null,
        result: r?.result ?? null,
        tick: ++ticks.current,
      });
      setUpdatedAt(Date.now());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e : new Error("failed"));
    } finally {
      loading.current = false;
    }
    if (again.current) await self.current();
  }, [api, planId]);
  useEffect(() => {
    self.current = reload;
  }, [reload]);

  useEffect(() => {
    // reload sets state only after the network answers.
    void reload();
    const tick = () => document.visibilityState === "visible" && void reload();
    const t = setInterval(tick, 15_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [reload]);

  // The browser's own online flag: the live line says "offline" at once, and a reload runs on return.
  const offline = useSyncExternalStore(subscribeOnline, () => navigator.onLine === false, () => false);
  const wasOffline = useRef(offline);
  useEffect(() => {
    if (wasOffline.current && !offline) void self.current();
    wasOffline.current = offline;
  }, [offline]);

  /** Apply a local change at once (a vote), then confirm with the server. */
  const patch = useCallback((fn: (d: PlanData) => PlanData) => setData((d) => (d ? fn(d) : d)), []);

  return { data, error, reload, patch, updatedAt, offline };
}

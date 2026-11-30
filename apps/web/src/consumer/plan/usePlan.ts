"use client";
// Loads a Plan and everything the plan home shows, and keeps it fresh while the page is open.
// Live totals: polling every 15 s while the tab is visible (the Realtime channel is a follow-up,
// STATUS.md; polling keeps the page light and works behind any proxy).
import type { ResponseOf } from "@tonightly/contracts";
import { ApiCallError } from "@tonightly/contracts";
import { useCallback, useEffect, useRef, useState } from "react";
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
};

export function usePlan(planId: string) {
  const { api } = useSession();
  const [data, setData] = useState<PlanData | null>(null);
  const [error, setError] = useState<ApiCallError | Error | null>(null);
  const loading = useRef(false);

  const reload = useCallback(async () => {
    if (loading.current) return;
    loading.current = true;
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
      });
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e : new Error("failed"));
    } finally {
      loading.current = false;
    }
  }, [api, planId]);

  useEffect(() => {
    // reload sets state only after the network answers; the rule cannot see past the await.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload();
    const tick = () => document.visibilityState === "visible" && void reload();
    const t = setInterval(tick, 15_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [reload]);

  /** Apply a local change at once (a vote), then confirm with the server. */
  const patch = useCallback((fn: (d: PlanData) => PlanData) => setData((d) => (d ? fn(d) : d)), []);

  return { data, error, reload, patch };
}

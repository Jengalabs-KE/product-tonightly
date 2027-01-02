/** Is this plan's night on (`night/logic/stage.ts`)? Read again every minute, with the winning event's own start when an event won. */
import { useEffect, useState } from "react";
import { useApi } from "@/src/shell/Shell";
import { nightStage, type NightStage } from "../../night/logic/stage";
import { isDecided } from "../logic/rules";
import type { PlanBundle } from "./usePlan";

export function useNow(everyMs = 60_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return now;
}

export function useNightStage(d: Pick<PlanBundle, "plan" | "pitches" | "result">): NightStage | null {
  const api = useApi();
  const now = useNow();
  const eventId = isDecided(d.plan.status) ? d.pitches.find((p) => p.id === d.result?.winningPitchId)?.eventId ?? null : null;
  const [event, setEvent] = useState<{ id: string; startsAt: string } | null>(null);
  useEffect(() => {
    if (!eventId) return;
    let live = true;
    // Not read: the plan's own time stands.
    api.call("getEvent", { params: { eventId } }).then((r) => live && setEvent({ id: eventId, startsAt: r.event.startsAt })).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [api, eventId]);
  return nightStage({ ...d.plan, startsAt: event && event.id === eventId ? event.startsAt : null }, now);
}

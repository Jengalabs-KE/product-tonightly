// PF21 (U1): where the phone's full-data screens get their data. Today: the made-up fixture shared with
// the web, only with EXPO_PUBLIC_U1=fixtures (the phone's side of the web's TONIGHTLY_U1 switch). Later:
// the live route, same shape.
import { loadU1, scenarioOf, type U1Data } from "@tonightly/contracts/u1-fixture";
import { useEffect, useState } from "react";
import { useOffline } from "@/src/shell/OfflineBanner";

/** Read as a literal `process.env.EXPO_PUBLIC_U1` so the bundler can inline it. */
export function isU1On(): boolean {
  return process.env.EXPO_PUBLIC_U1 === "fixtures";
}

export type U1State = { data: U1Data | null; now: Date; reload: () => void };

/** `state` picks a board scenario (stale, error, offline...), as the web's ?state= does. */
export function useU1(state: unknown): U1State {
  const scenario = scenarioOf(state);
  const offline = useOffline();
  const [tick, setTick] = useState(0);
  const [held, setHeld] = useState<{ key: string; data: U1Data; at: Date } | null>(null);
  const key = `${scenario}:${tick}`;
  useEffect(() => {
    let live = true;
    const at = new Date();
    void loadU1(scenario, at).then((data) => live && setHeld({ key, data, at }));
    return () => {
      live = false;
    };
  }, [scenario, key]);
  const mine = held?.key === key ? held : null;
  // With no internet the lists on screen are saved ones: they carry their time and claim nothing newer.
  const data = mine && offline && mine.data.status === "ready" && !mine.data.savedAt ? { ...mine.data, savedAt: mine.at.toISOString() } : (mine?.data ?? null);
  return { data, now: new Date(), reload: () => setTick((t) => t + 1) };
}

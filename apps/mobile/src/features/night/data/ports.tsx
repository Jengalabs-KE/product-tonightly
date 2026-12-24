/**
 * Which Square up and device ports the night screens use. By default: the live Square up routes
 * through the app's typed client and the phone's own tools. Screen tests hand in their own.
 */
import type { Client } from "@tonightly/contracts";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { forgetWithPerson } from "@/src/shell/personMemory";
import { useShell } from "@/src/shell/Shell";
import { phoneDevice, type NightDevice } from "./device";
import { liveSquareUps } from "./liveSquareUp";
import type { SquareUp, SquareUpPort } from "./squareUp";

export interface NightPorts {
  squareUps?: SquareUpPort;
  device?: NightDevice;
  now?: () => number;
  /** How often the open Square up is read again (tests make it short). */
  pollMs?: number;
}

const Ctx = createContext<NightPorts>({});

/** One live port per client, so every screen part that changes the Square up tells every part that shows it. */
let liveByClient = new WeakMap<object, SquareUpPort>();
// A port knows the names of the people in the plans it showed.
forgetWithPerson(() => { liveByClient = new WeakMap(); });
function liveFor(api: Client): SquareUpPort {
  let port = liveByClient.get(api);
  if (!port) {
    port = liveSquareUps(api);
    liveByClient.set(api, port);
  }
  return port;
}

export function NightPortsProvider({ ports, children }: { ports: NightPorts; children: ReactNode }) {
  return <Ctx.Provider value={ports}>{children}</Ctx.Provider>;
}

export function useNightPorts(): Required<NightPorts> {
  const given = useContext(Ctx);
  const { api } = useShell();
  return useMemo(
    () => ({
      squareUps: given.squareUps ?? liveFor(api),
      device: given.device ?? phoneDevice,
      now: given.now ?? Date.now,
      pollMs: given.pollMs ?? SQUARE_UP_POLL_MS,
    }),
    [given, api],
  );
}

/** How often the open Square up is read again, so a payer's "I paid" shows to the organiser. */
export const SQUARE_UP_POLL_MS = 15_000;

/**
 * The plan's Square up, kept current. `su` is `undefined` while loading, `null` when there isn't
 * one yet, and `error` is set when the routes can't be reached: that is never read as "none", so
 * the person is never offered a second Square up on top of one they can't see.
 */
export function useSquareUp(
  planId: string,
  viewerId: string | null,
  names: Record<string, string>,
): { su: SquareUp | null | undefined; error: boolean; reload(): void } {
  const { squareUps, pollMs } = useNightPorts();
  const [su, setSu] = useState<SquareUp | null | undefined>(undefined);
  const [error, setError] = useState(false);
  const [n, setN] = useState(0);
  // The names only label lines: a new object each render must not restart the reads.
  const namesKey = JSON.stringify(names);
  useEffect(() => {
    if (!viewerId) return;
    let live = true;
    const given = JSON.parse(namesKey) as Record<string, string>;
    const read = () =>
      squareUps
        .get(planId, viewerId, given)
        .then((x) => {
          if (!live) return;
          setSu(x);
          setError(false);
        })
        .catch(() => live && setError(true));
    void read();
    const off = squareUps.subscribe(planId, viewerId, (x) => live && (setSu(x), setError(false)));
    const timer = setInterval(() => void read(), pollMs);
    return () => {
      live = false;
      off();
      clearInterval(timer);
    };
  }, [squareUps, pollMs, planId, viewerId, namesKey, n]);
  return { su, error, reload: () => setN((x) => x + 1) };
}

/**
 * Which Square up, STK and device ports the night screens use. Today: the Square up stand-in on this
 * phone, the STK sandbox (only when the flag is on) and the phone's own tools. When the routes are in
 * packages/contracts, live ports replace them here and nowhere else.
 */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Kv } from "@/src/shell/kv";
import { useShell } from "@/src/shell/Shell";
import { phoneDevice, type NightDevice } from "./device";
import { localSquareUps, type SquareUp, type SquareUpPort } from "./squareUp";
import { STK_FLAG, sandboxStk, type StkPort } from "./stk";

export interface NightPorts {
  squareUps?: SquareUpPort;
  /** Null: the STK screens are off (the launch default). */
  stk?: StkPort | null;
  device?: NightDevice;
  /** A partner venue's till for STK (V1). Null for every venue until a partner is signed. */
  venueTill?: (placeId: string) => Promise<{ registeredName: string; till: string } | null>;
  now?: () => number;
}

const Ctx = createContext<NightPorts>({});

export function NightPortsProvider({ ports, children }: { ports: NightPorts; children: ReactNode }) {
  return <Ctx.Provider value={ports}>{children}</Ctx.Provider>;
}

const byKv = new WeakMap<Kv, SquareUpPort>();
const stkDefault = STK_FLAG ? sandboxStk() : null;
const noTill = async () => null;

export function useNightPorts(): Required<NightPorts> {
  const given = useContext(Ctx);
  const { kv } = useShell();
  return useMemo(() => {
    let squareUps = given.squareUps;
    if (!squareUps) {
      squareUps = byKv.get(kv) ?? localSquareUps({ kv });
      byKv.set(kv, squareUps);
    }
    return {
      squareUps,
      stk: given.stk === undefined ? stkDefault : given.stk,
      device: given.device ?? phoneDevice,
      venueTill: given.venueTill ?? noTill,
      now: given.now ?? Date.now,
    };
  }, [given, kv]);
}

/** The plan's Square up for this account, kept current. `undefined` while loading. */
export function useSquareUp(planId: string, viewerId: string | null): { su: SquareUp | null | undefined; reload(): void } {
  const { squareUps } = useNightPorts();
  const [su, setSu] = useState<SquareUp | null | undefined>(undefined);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!viewerId) return;
    let live = true;
    squareUps.get(planId, viewerId).then((x) => live && setSu(x)).catch(() => live && setSu(null));
    const off = squareUps.subscribe(planId, viewerId, (x) => live && setSu(x));
    return () => {
      live = false;
      off();
    };
  }, [squareUps, planId, viewerId, n]);
  return { su, reload: () => setN((x) => x + 1) };
}

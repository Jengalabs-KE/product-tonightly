/** Which desk port the screens use: today the stand-in; the live port replaces it here and nowhere else. */
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { BookingView } from "../logic/types";
import { localDesk, viewOfLocal, type DeskPort } from "./deskBooking";
import { useBooking } from "./bookingPort";

const dev = (typeof __DEV__ !== "undefined" && __DEV__) || process.env.EXPO_PUBLIC_BOOKING_TEST_MODE === "1";
const shared = localDesk({ available: dev, testMode: dev });
const Ctx = createContext<DeskPort>(shared);

export function DeskPortProvider({ port, children }: { port: DeskPort; children: ReactNode }) {
  return <Ctx.Provider value={port}>{children}</Ctx.Provider>;
}

export function useDesk(): DeskPort {
  return useContext(Ctx);
}

/** The desk's own record of the plan's booking (hold, agent, self route). `undefined` while loading. */
export function useDeskBooking(planId: string): BookingView | null | undefined {
  const port = useDesk();
  const [desk, setDesk] = useState<BookingView | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    port.get(planId).then((x) => live && setDesk(x)).catch(() => live && setDesk(null));
    const off = port.subscribe(planId, (x) => live && setDesk(x));
    return () => {
      live = false;
      off();
    };
  }, [port, planId]);
  return desk;
}

/** The plan's booking as one view: the desk's record first, else the phone's own (B14). `undefined` while loading. */
export function useBookingView(planId: string): BookingView | null | undefined {
  const desk = useDeskBooking(planId);
  const local = useBooking(planId);
  if (desk === undefined || local === undefined) return undefined;
  return desk ?? viewOfLocal(local);
}

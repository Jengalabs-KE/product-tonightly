/**
 * Which booking port the screens use. Today the local stand-in (no booking routes yet; B29). When
 * B29's routes are in packages/contracts, a live port replaces it here and nowhere else.
 */
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { localBookings, type Booking, type BookingPort } from "./booking";

const shared = localBookings();
const Ctx = createContext<BookingPort>(shared);

export function BookingPortProvider({ port, children }: { port: BookingPort; children: ReactNode }) {
  return <Ctx.Provider value={port}>{children}</Ctx.Provider>;
}

export function useBookings(): BookingPort {
  return useContext(Ctx);
}

/** The Plan's booking, kept current. `undefined` while loading. */
export function useBooking(planId: string): Booking | null | undefined {
  const port = useBookings();
  const [b, setB] = useState<Booking | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    port.get(planId).then((x) => live && setB(x)).catch(() => live && setB(null));
    const off = port.subscribe(planId, (x) => live && setB(x));
    return () => {
      live = false;
      off();
    };
  }, [port, planId]);
  return b;
}

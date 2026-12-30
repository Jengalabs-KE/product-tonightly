/**
 * Which booking port the screens use. In the app the plan's booking is always the server's
 * (`serverBookings.ts`), so everyone in the plan sees the same table. Only Tilly's own route differs by
 * build: the local stand-in by default, and with EXPO_PUBLIC_TILLY_BOOKING=1 the live port (pb5,
 * `tillyBookings.ts`) on the API, which books demo venues only.
 */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { API_URL } from "@/src/shell/config";
import { asOneAccount } from "@/src/shell/oneAccount";
import { useTimesLeft } from "@/src/shell/onePerson";
import { forgetWithPerson } from "@/src/shell/personMemory";
import { useShell } from "@/src/shell/Shell";
import { isStoreBuild } from "@/src/shell/storeBuild";
import { localBookings, type Booking, type BookingPort } from "./booking";
import { serverBookings } from "./serverBookings";
import { tillyBookings, tillyCaller, type BookingCall } from "./tillyBookings";

// Dev and test builds play Tilly's WhatsApp route on the phone ("Test mode"). A release build without
// the live port offers only the do-it-yourself routes: no venue counts as opted in.
// EXPO_PUBLIC_BOOKING_TEST_MODE=1 turns test mode on in a preview build (the browser walk uses it);
// the build also needs EXPO_PUBLIC_PREVIEW_BUILD=1.
// Only a dev build or a marked preview build may (shell/storeBuild.ts): a pretend "the venue said yes"
// never reaches a real person.
export const bookingTestMode = (dev: boolean = typeof __DEV__ !== "undefined" && __DEV__, store: boolean = isStoreBuild()): boolean =>
  !store && (dev || process.env.EXPO_PUBLIC_BOOKING_TEST_MODE === "1");
const dev = bookingTestMode();
const standIn = (): BookingPort => (dev ? localBookings() : localBookings({ optedIn: () => false, testMode: false }));
let shared = standIn();
forgetWithPerson(() => { shared = standIn(); });
/** The live port is on only when the build says so (read at build time; never a secret). */
export const TILLY_BOOKING_LIVE = process.env.EXPO_PUBLIC_TILLY_BOOKING === "1";
const Ctx = createContext<BookingPort | null>(null);

export function BookingPortProvider({ port, children }: { port: BookingPort; children: ReactNode }) {
  return <Ctx.Provider value={port}>{children}</Ctx.Provider>;
}

/** Inside the shell: the plan's booking on the server, around Tilly's live port when EXPO_PUBLIC_TILLY_BOOKING=1. */
export function LiveBookingPort({ children, on = TILLY_BOOKING_LIVE }: { children: ReactNode; on?: boolean }) {
  const shell = useShell();
  // The ports keep the bookings they showed: each person gets new ones.
  const left = useTimesLeft();
  const outer = useBookings();
  const port = useMemo(() => {
    // Like every other call: for one account only, and an answer that comes after they left is dropped.
    const call: BookingCall = (name, req) =>
      asOneAccount(shell.session, (token) => tillyCaller({ baseUrl: API_URL, getToken: () => token, deviceId: shell.deviceId })(name, req));
    const base = on ? tillyBookings({ call, api: shell.api, fallback: localBookings({ optedIn: () => false, testMode: false }) }) : outer;
    return serverBookings({ call, api: shell.api, base });
    // `left` makes new ones.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, shell, outer, left]);
  return <BookingPortProvider port={port}>{children}</BookingPortProvider>;
}

export function useBookings(): BookingPort {
  return useContext(Ctx) ?? shared;
}

/** The Plan's booking, kept current. `undefined` while loading, or with no plan to ask for. */
export function useBooking(planId: string | null): Booking | null | undefined {
  const port = useBookings();
  const [b, setB] = useState<Booking | null | undefined>(undefined);
  useEffect(() => {
    if (!planId) return;
    let live = true;
    // What came while the first read was out is newer than it: that read is then dropped, also when it failed.
    let newer = false;
    const first = (x: Booking | null) => {
      if (live && !newer) setB(x);
    };
    port.get(planId).then(first, () => first(null));
    const off = port.subscribe(planId, (x) => {
      newer = true;
      if (live) setB(x);
    });
    return () => {
      live = false;
      off();
    };
  }, [port, planId]);
  return b;
}

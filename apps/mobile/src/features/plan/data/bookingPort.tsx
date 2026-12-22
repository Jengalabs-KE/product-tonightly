/**
 * Which booking port the screens use. By default the local stand-in. With EXPO_PUBLIC_TILLY_BOOKING=1
 * the live port (pb5, `tillyBookings.ts`) runs Tilly's route on the API, which books demo venues only.
 */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { API_URL } from "@/src/shell/config";
import { useShell } from "@/src/shell/Shell";
import { isStoreBuild } from "@/src/shell/storeBuild";
import { localBookings, type Booking, type BookingPort } from "./booking";
import { tillyBookings, tillyCaller } from "./tillyBookings";

// Dev and test builds play Tilly's WhatsApp route on the phone ("Test mode"). A release build without
// the live port offers only the do-it-yourself routes: no venue counts as opted in.
// EXPO_PUBLIC_BOOKING_TEST_MODE=1 turns test mode on in a preview build (the browser walk uses it);
// the build also needs EXPO_PUBLIC_PREVIEW_BUILD=1.
// Only a dev build or a marked preview build may (shell/storeBuild.ts): a pretend "the venue said yes"
// never reaches a real person.
export const bookingTestMode = (dev: boolean = typeof __DEV__ !== "undefined" && __DEV__, store: boolean = isStoreBuild()): boolean =>
  !store && (dev || process.env.EXPO_PUBLIC_BOOKING_TEST_MODE === "1");
const dev = bookingTestMode();
const shared = dev ? localBookings() : localBookings({ optedIn: () => false, testMode: false });
/** The live port is on only when the build says so (read at build time; never a secret). */
export const TILLY_BOOKING_LIVE = process.env.EXPO_PUBLIC_TILLY_BOOKING === "1";
const Ctx = createContext<BookingPort>(shared);

export function BookingPortProvider({ port, children }: { port: BookingPort; children: ReactNode }) {
  return <Ctx.Provider value={port}>{children}</Ctx.Provider>;
}

/** Inside the shell: swaps in the live port when EXPO_PUBLIC_TILLY_BOOKING=1, else changes nothing. */
export function LiveBookingPort({ children, on = TILLY_BOOKING_LIVE }: { children: ReactNode; on?: boolean }) {
  const shell = useShell();
  const port = useMemo(
    () =>
      on
        ? tillyBookings({
            call: tillyCaller({ baseUrl: API_URL, getToken: () => shell.session.getAccessToken(), deviceId: shell.deviceId }),
            api: shell.api,
            // Own WhatsApp and calls stay on the phone, as before; no venue is "opted in" there.
            fallback: localBookings({ optedIn: () => false, testMode: false }),
          })
        : null,
    [on, shell],
  );
  return port ? <BookingPortProvider port={port}>{children}</BookingPortProvider> : <>{children}</>;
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

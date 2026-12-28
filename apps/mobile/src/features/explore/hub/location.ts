/**
 * Where to measure from. The device location is used only when the person said yes to C-LOC
 * (docs/legal/07) and the phone allows it, and only while the app is open; it is sent with a
 * request and never stored (on the phone or by us). Otherwise the person can pick an area, which
 * is kept on this phone; otherwise the API measures from their home area or the city centre and
 * the cards say so.
 */
import * as Location from "expo-location";
import { useFocusEffect } from "expo-router";
import { AppState } from "react-native";
import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { LAUNCH_AREAS } from "@tonightly/geo";
import { takenBack, useKept, useWanted, wantedNow } from "@/src/features/me/data/choices";
import { answerConsent } from "@/src/shell/consent";
import { C_LOC } from "@/src/shell/consents";
import { PLATFORM } from "@/src/shell/config";
import { useShell, useSession } from "@/src/shell/Shell";
import type { Where } from "./feeds";

export interface DeviceLocation {
  /** The phone's permission, without asking. */
  allowed(): Promise<boolean>;
  /** Ask the phone (only after a yes to C-LOC). */
  ask(): Promise<boolean>;
  /** One reading, rounded to about 100 m. Null when the phone can't say. */
  current(): Promise<{ lat: number; lng: number } | null>;
}

const round = (n: number) => Math.round(n * 1000) / 1000;

export const deviceLocation: DeviceLocation = {
  async allowed() {
    try {
      return (await Location.getForegroundPermissionsAsync()).granted;
    } catch {
      return false;
    }
  },
  async ask() {
    try {
      return (await Location.requestForegroundPermissionsAsync()).granted;
    } catch {
      return false;
    }
  },
  async current() {
    try {
      const last = await Location.getLastKnownPositionAsync({ maxAge: 10 * 60_000 }).catch(() => null);
      const p = last ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
      return { lat: round(p.coords.latitude), lng: round(p.coords.longitude) };
    } catch {
      return null;
    }
  },
};

/** The picked area, kept on this phone per account (a new person doesn't start in the last one's area). */
export const AREA_KEY = "tonightly.hub.area";
export const areaKey = (who: string) => `${AREA_KEY}.${who}`;

/** The nine launch areas, as the person picks one (packages/geo). */
export const AREA_CHOICES = LAUNCH_AREAS.map((a) => ({ name: a.name, lat: a.centre.lat, lng: a.centre.lng }));

export type LocationState =
  /** Not known yet (loading). */
  | { kind: "loading" }
  /** Location consent not answered: ask in context with ConsentCard. */
  | { kind: "ask" }
  /** Using the device. */
  | { kind: "device"; lat: number; lng: number }
  /** A picked area. */
  | { kind: "area"; name: string; lat: number; lng: number }
  /** Neither: the API measures from home or the city centre. */
  | { kind: "none"; reason: "declined" | "phone_off" | "signed_out" };

/**
 * The C-LOC answer, kept apart from where we measure from: an area can be picked whatever the answer,
 * but the device is used only after a recorded yes. `unknown`: signed out, or the API couldn't say.
 */
export type LocationConsent = "yes" | "no" | "unanswered" | "unknown";

export interface HubLocation {
  state: LocationState;
  consent: LocationConsent;
  signedIn: boolean;
  /** Signed in with a recorded yes: "Use my location" may be offered. */
  canUseDevice: boolean;
  /** Signed in and never answered: ask in context (even when an area is picked). */
  shouldAsk: boolean;
  where: Where;
  /** Label for the header: "Near you", "Westlands", "Nairobi". */
  label: string;
  /** Answer the in-context C-LOC ask. */
  answer(yes: boolean): Promise<boolean>;
  /** Use the device (asks the phone if needed). Refuses without a recorded yes. */
  locateMe(): Promise<void>;
  pickArea(name: string | null): Promise<void>;
  busy: boolean;
  /** Shown after the phone refused although the person said yes, or a save failed. */
  note: string | null;
}

const Ctx = createContext<HubLocation | null>(null);

/** Each hub screen holds its own copy; a change on one (an area picked, a yes) refreshes the others. */
const listeners = new Set<() => void>();
const changed = (except: () => void) => listeners.forEach((l) => l !== except && l());

function useLocationState(device: DeviceLocation): HubLocation {
  const { api, analytics, kv, session: store } = useShell();
  const session = useSession();
  const [held, setState] = useState<LocationState>({ kind: "loading" });
  const [answered, setConsent] = useState<LocationConsent>("unknown");
  const consentRef = useRef<LocationConsent>("unknown");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const live = useRef(true);
  useEffect(() => () => void (live.current = false), []);
  const signedIn = session.status === "signedIn";
  const who = signedIn ? session.user.id : "out";
  const keep = useCallback((c: LocationConsent) => {
    consentRef.current = c;
    setConsent(c);
  }, []);

  const fromArea = useCallback(async (): Promise<LocationState | null> => {
    const name = await kv.get(areaKey(who)).catch(() => null);
    const a = AREA_CHOICES.find((x) => x.name === name);
    return a ? { kind: "area", ...a } : null;
  }, [kv, who]);

  // Reads can overlap (mount, focus, another screen's change): only the newest may set the state.
  const gen = useRef(0);
  const read = useCallback(async () => {
    const my = ++gen.current;
    const current = () => live.current && my === gen.current;
    const area = await fromArea();
    if (!current()) return;
    if (!signedIn) {
      keep("unknown");
      return setState(area ?? { kind: "none", reason: "signed_out" });
    }
    let c: LocationConsent = "unknown";
    // A yes that is being taken back is not used, whatever the server still says.
    const back = takenBack("consent", "location");
    try {
      const r = await api.call("listConsents");
      const found = r.consents.find((x) => x.type === "location");
      c = found ? (found.granted ? "yes" : "no") : "unanswered";
    } catch {
      c = "unknown"; // never ask again or use the device on a guess
    }
    if (!current()) return;
    if (back()) c = "no";
    keep(c);
    if (c === "yes" && (await device.allowed())) {
      const p = await device.current();
      if (!current()) return;
      if (p && !back()) return setState({ kind: "device", ...p });
      if (back()) keep((c = "no"));
    }
    if (area) return setState(area);
    if (c === "unanswered") return setState({ kind: "ask" });
    setState({ kind: "none", reason: c === "yes" ? "phone_off" : c === "no" ? "declined" : "signed_out" });
  }, [api, device, fromArea, keep, signedIn]);

  const selfRef = useRef<() => void>(() => undefined);
  const notify = useCallback(() => changed(selfRef.current), []);
  useEffect(() => {
    if (session.status === "loading") return;
    const l = () => void read();
    // After this render (read() sets state once the phone and the API answer).
    void Promise.resolve().then(l);
    selfRef.current = l;
    listeners.add(l);
    return () => void listeners.delete(l);
  }, [read, session.status]);

  // docs/legal/07 rule 7: a withdrawal (in Settings, B17) takes effect at once. Tabs stay mounted,
  // so read the answer again whenever this screen comes back into view or the app to the front.
  useFocusEffect(useCallback(() => {
    if (session.status !== "loading") void read();
  }, [read, session.status]));
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active" && session.status !== "loading") void read();
    });
    return () => sub.remove();
  }, [read, session.status]);

  const locateMe = useCallback(async () => {
    // The phone is never asked, and its position never read, without a recorded yes (docs/legal/07 rule 6).
    if (!signedIn || consentRef.current !== "yes" || wantedNow("consent", "location") === false) return;
    const back = takenBack("consent", "location");
    // Asked for by this person: once they have left the phone, it is not used for whoever is there.
    const left = store.timesLeft();
    gen.current++;
    setBusy(true);
    setNote(null);
    try {
      const ok = (await device.allowed()) || (await device.ask());
      const p = ok ? await device.current() : null;
      if (back() || store.timesLeft() !== left) return;
      if (p) {
        await kv.remove(areaKey(who)).catch(() => undefined);
        if (store.timesLeft() !== left) return;
        setState({ kind: "device", ...p });
        notify();
      } else {
        setNote(ok ? "Your phone couldn't find your location. Pick an area instead." : "Location is off for Plansy in your phone's settings. Pick an area instead.");
        setState((await fromArea()) ?? { kind: "none", reason: "phone_off" });
      }
    } finally {
      if (live.current) setBusy(false);
    }
  }, [device, fromArea, kv, notify, signedIn, store, who]);

  const answer = useCallback(async (yes: boolean) => {
    if (!signedIn) return false;
    const left = store.timesLeft();
    setBusy(true);
    setNote(null);
    try {
      await answerConsent({ api, analytics, surface: `${PLATFORM}.explore` }, C_LOC, yes);
    } catch {
      setNote("We couldn't save that. Try again in a moment.");
      setBusy(false);
      return false;
    }
    setBusy(false);
    if (store.timesLeft() !== left) return false;
    gen.current++; // a read that started before this answer must not bring the ask back
    keep(yes ? "yes" : "no");
    if (yes) await locateMe();
    else setState((await fromArea()) ?? { kind: "none", reason: "declined" });
    notify();
    return true;
  }, [analytics, api, fromArea, keep, notify, locateMe, signedIn, store]);

  const pickArea = useCallback(async (name: string | null) => {
    if (!name) {
      await kv.remove(areaKey(who)).catch(() => undefined);
      await read();
      return notify();
    }
    const a = AREA_CHOICES.find((x) => x.name === name);
    if (!a) return;
    await kv.set(areaKey(who), a.name).catch(() => undefined);
    setState({ kind: "area", ...a });
    notify();
  }, [kv, notify, read, who]);

  // Turned off while the tab stays in view: the device is left out from the tap, and the answer is read again when
  // the server has it or has refused.
  const off = useWanted("consent")("location") === false;
  useKept("consent", (row) => {
    if (row.type !== "location" || row.granted) return;
    gen.current++;
    keep("no");
    setState((s) => (s.kind === "device" ? { kind: "none", reason: "declined" } : s));
    void read();
  }, read);
  useEffect(() => {
    // After this render, as above.
    if (off) void Promise.resolve().then(read);
  }, [off, read]);

  return useMemo(() => {
    const state: LocationState = off && held.kind === "device" ? { kind: "none", reason: "declined" } : held;
    const consent: LocationConsent = off ? "no" : answered;
    const where: Where = state.kind === "device" ? { lat: state.lat, lng: state.lng, pointFrom: "device" } : state.kind === "area" ? { lat: state.lat, lng: state.lng, areaName: state.name, pointFrom: "area" } : {};
    const label = state.kind === "device" ? "Near you" : state.kind === "area" ? state.name : "Nairobi";
    const canUseDevice = signedIn && consent === "yes";
    const shouldAsk = signedIn && consent === "unanswered";
    return { state, consent, signedIn, canUseDevice, shouldAsk, where, label, answer, locateMe, pickArea, busy, note };
  }, [answer, answered, busy, held, note, off, pickArea, signedIn, locateMe]);
}

/** One location for every hub screen, so Tonight and Explore agree. */
export function HubLocationProvider({ children, device = deviceLocation }: { children: ReactNode; device?: DeviceLocation }) {
  const value = useLocationState(device);
  return createElement(Ctx.Provider, { value }, children);
}

export function useHubLocation(): HubLocation {
  const v = useContext(Ctx);
  if (!v) throw new Error("useHubLocation outside HubLocationProvider");
  return v;
}

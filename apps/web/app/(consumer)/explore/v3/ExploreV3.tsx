"use client";

// The v3 Explore on the page: the address holds the state, a tap is an action, and `step` (nav.ts) says
// where it goes. The place page and the Me setting are other pages: those two taps leave Explore.
import { EXPLORE_NOW, searchExplore } from "@tonightly/contracts";
import { useRouter } from "next/navigation";
import { useSyncExternalStore, type ComponentType } from "react";
import { ExploreFilters, ExploreSearchEmpty, ExploreSearch, ExploreArea, ExploreEmpty, ExploreError, ExploreFiltered, ExploreHome, ExploreLoading, ExploreLowData, ExploreMap, ExploreMapEmpty, ExploreMapOffline, ExploreMapPin, ExploreOffline, LocationConsent, type ScreenProps } from "./ExploreScreens";
import { useOffline } from "./useOffline";
import { ScreenBoundary } from "./ScreenBoundary";
import { useLowData } from "@/src/consumer/components/LowDataSwitch";
import { hrefV3, screenWhenOffline, step, type Action, type ScreenId, type V3State } from "@tonightly/contracts";
import { CardGrow } from "../CardGrow";

export const SCREEN_VIEW: Partial<Record<ScreenId, ComponentType<ScreenProps>>> = {
  explore: ExploreHome, "explore-filtered": ExploreFiltered, "explore-area": ExploreArea, "explore-map": ExploreMap, "explore-map-pin": ExploreMapPin,
  "explore-empty": ExploreEmpty, "explore-map-empty": ExploreMapEmpty, "explore-offline": ExploreOffline, "explore-map-offline": ExploreMapOffline,
  "explore-error": ExploreError, "low-data": ExploreLowData, search: ExploreSearch, "search-empty": ExploreSearchEmpty, filters: ExploreFilters, "location-consent": LocationConsent,
};

/** Where a tap that leaves Explore goes. */
export function leaveHref(next: V3State): string | null {
  if (next.screen === "place") return next.pin ? `/places/${encodeURIComponent(next.pin)}` : "/explore";
  if (next.screen === "me-low-data") return "/me";
  if (next.screen === "event") return next.pin ? `/events/${encodeURIComponent(next.pin)}` : "/explore";
  return null;
}

/** Whether the browser said yes to location in this tab. Kept in the tab only, never in the address. */
const LOCATED_KEY = "plansy.explore.located";
const LOCATED_EVENT = "plansy-explore-located";
const readLocated = () => { try { return sessionStorage.getItem(LOCATED_KEY) === "1"; } catch { return false; } };
const subscribeLocated = (cb: () => void) => { window.addEventListener(LOCATED_EVENT, cb); return () => window.removeEventListener(LOCATED_EVENT, cb); };
function useLocated(): [boolean, (v: boolean) => void] {
  const located = useSyncExternalStore(subscribeLocated, readLocated, () => false);
  return [located, (v) => { try { sessionStorage.setItem(LOCATED_KEY, v ? "1" : "0"); } catch { /* storage off: distances stay off */ } window.dispatchEvent(new Event(LOCATED_EVENT)); }];
}

export function ExploreV3({ state: fromAddress, nowIso }: { state: V3State; nowIso?: string }) {
  const router = useRouter();
  const [located, setLocated] = useLocated();
  // The one low-data switch (Me, the footer, or the browser asking to save data) counts, as well as ?lowdata=1.
  const lowOn = useLowData();
  const state = { ...fromAddress, located };
  // A search with words and no match is the empty search, whichever address it came from.
  const asked = state.screen === "search" && state.q && searchExplore(state.q, { everyday: state.everyday }).total === 0 ? "search-empty" : state.screen;
  // No internet: the lists and the map become the offline screens (saved places only); back online, the asked screen returns.
  const offline = useOffline();
  const screen = screenWhenOffline(asked, offline);
  const View = SCREEN_VIEW[screen] ?? ExploreLoading;
  const go = (a: Action) => {
    // "Allow" is only a yes to our own question: the browser must say yes too before any distance shows.
    if (a.type === "allow-location") {
      const to = (allowed: boolean) => { setLocated(allowed); router.push(hrefV3(step(state, { type: "not-now" }))); };
      if (typeof navigator === "undefined" || !navigator.geolocation) return to(false);
      navigator.geolocation.getCurrentPosition(() => to(true), () => to(false), { maximumAge: 600_000, timeout: 10_000 });
      return;
    }
    const next = step(state, a);
    router.push(leaveHref(next) ?? hrefV3(next));
  };
  const props = { go, now: new Date(nowIso ?? EXPLORE_NOW), area: state.area, chips: state.chips, located: state.located, pin: state.pin, from: state.from, lowData: state.lowData, lowSwitch: lowOn, everyday: state.everyday, q: state.q };
  // A screen that fails to draw shows the Explore error screen; Try again draws it anew.
  return (
    <>
      <CardGrow />
      <ScreenBoundary resetKey={`${screen}|${state.area}|${state.chips.join(",")}|${state.pin ?? ""}|${state.q ?? ""}`}
        fallback={(retry) => <ExploreError {...props} go={(a) => (a.type === "retry" ? retry() : go(a))} />}>
        <View {...props} />
      </ScreenBoundary>
    </>
  );
}

"use client";

// The v3 Explore on the page: the address holds the state, a tap is an action, and `step` (nav.ts) says
// where it goes. The place page and the Me setting are other pages: those two taps leave Explore.
import { EXPLORE_NOW, searchExplore } from "@tonightly/contracts";
import { useRouter } from "next/navigation";
import type { ComponentType } from "react";
import { ExploreFilters, ExploreSearchEmpty, ExploreSearch, ExploreArea, ExploreEmpty, ExploreError, ExploreFiltered, ExploreHome, ExploreLoading, ExploreLowData, ExploreMap, ExploreMapEmpty, ExploreMapOffline, ExploreMapPin, ExploreOffline, LocationConsent, type ScreenProps } from "./ExploreScreens";
import { hrefV3, step, type Action, type ScreenId, type V3State } from "@tonightly/contracts";

export const SCREEN_VIEW: Partial<Record<ScreenId, ComponentType<ScreenProps>>> = {
  explore: ExploreHome, "explore-filtered": ExploreFiltered, "explore-area": ExploreArea, "explore-map": ExploreMap, "explore-map-pin": ExploreMapPin,
  "explore-empty": ExploreEmpty, "explore-map-empty": ExploreMapEmpty, "explore-offline": ExploreOffline, "explore-map-offline": ExploreMapOffline,
  "explore-error": ExploreError, "low-data": ExploreLowData, search: ExploreSearch, "search-empty": ExploreSearchEmpty, filters: ExploreFilters, "location-consent": LocationConsent,
};

/** Where a tap that leaves Explore goes. */
export function leaveHref(next: V3State): string | null {
  if (next.screen === "place") return next.pin ? `/places/${encodeURIComponent(next.pin)}` : "/explore";
  if (next.screen === "me-low-data") return "/me";
  return null;
}

export function ExploreV3({ state, nowIso }: { state: V3State; nowIso?: string }) {
  const router = useRouter();
  // A search with words and no match is the empty search, whichever address it came from.
  const screen = state.screen === "search" && state.q && searchExplore(state.q).total === 0 ? "search-empty" : state.screen;
  const View = SCREEN_VIEW[screen] ?? ExploreLoading;
  const go = (a: Action) => {
    // "Allow" is only a yes to our own question: the browser must say yes too before any distance shows.
    if (a.type === "allow-location") {
      const to = (allowed: boolean) => router.push(hrefV3({ ...step(state, { type: "not-now" }), located: allowed }));
      if (typeof navigator === "undefined" || !navigator.geolocation) return to(false);
      navigator.geolocation.getCurrentPosition(() => to(true), () => to(false), { maximumAge: 600_000, timeout: 10_000 });
      return;
    }
    const next = step(state, a);
    router.push(leaveHref(next) ?? hrefV3(next));
  };
  return <View go={go} now={new Date(nowIso ?? EXPLORE_NOW)} area={state.area} chips={state.chips} located={state.located} pin={state.pin} lowData={state.lowData} q={state.q} />;
}

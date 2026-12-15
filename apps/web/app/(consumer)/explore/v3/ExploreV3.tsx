"use client";

// The v3 Explore on the page: the address holds the state, a tap is an action, and `step` (nav.ts) says
// where it goes. The place page and the Me setting are other pages: those two taps leave Explore.
import { EXPLORE_NOW } from "@tonightly/contracts";
import { useRouter } from "next/navigation";
import type { ComponentType } from "react";
import { ExploreSearch, ExploreArea, ExploreEmpty, ExploreError, ExploreFiltered, ExploreHome, ExploreLoading, ExploreLowData, ExploreMap, ExploreMapEmpty, ExploreMapOffline, ExploreMapPin, ExploreOffline, LocationConsent, type ScreenProps } from "./ExploreScreens";
import { hrefV3, step, type Action, type ScreenId, type V3State } from "@tonightly/contracts";

export const SCREEN_VIEW: Partial<Record<ScreenId, ComponentType<ScreenProps>>> = {
  explore: ExploreHome, "explore-filtered": ExploreFiltered, "explore-area": ExploreArea, "explore-map": ExploreMap, "explore-map-pin": ExploreMapPin,
  "explore-empty": ExploreEmpty, "explore-map-empty": ExploreMapEmpty, "explore-offline": ExploreOffline, "explore-map-offline": ExploreMapOffline,
  "explore-error": ExploreError, "low-data": ExploreLowData, search: ExploreSearch, "search-empty": ExploreSearch, "location-consent": LocationConsent,
};

/** Where a tap that leaves Explore goes. */
export function leaveHref(next: V3State): string | null {
  if (next.screen === "place") return next.pin ? `/places/${encodeURIComponent(next.pin)}` : "/explore";
  if (next.screen === "me-low-data") return "/me";
  return null;
}

export function ExploreV3({ state, nowIso }: { state: V3State; nowIso?: string }) {
  const router = useRouter();
  const View = SCREEN_VIEW[state.screen] ?? ExploreLoading;
  const go = (a: Action) => {
    const next = step(state, a);
    router.push(leaveHref(next) ?? hrefV3(next));
  };
  return <View go={go} now={new Date(nowIso ?? EXPLORE_NOW)} area={state.area} chips={state.chips} located={state.located} pin={state.pin} lowData={state.lowData} />;
}

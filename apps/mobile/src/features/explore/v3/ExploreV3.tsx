// The v3 Explore on the phone: it keeps the V3State, draws the screen for it, and moves with `step` (contracts).
// The two taps that leave Explore go to the app's own routes: the place page, and the low-data setting in Settings.
import { EXPLORE_EVENTS, liveEvents, AREA_CHIPS, screenWhenOffline, EXPLORE_AREAS, EXPLORE_NOW, EXPLORE_PLACES, EXPLORE_SHELVES, SAVED_LIST, chipWords, parseV3, searchExplore, step, type Action, type V3State } from "@tonightly/contracts";
import { useRouter } from "expo-router";
import { useRef, useState, type ReactNode } from "react";
import { nav } from "../../me/nav";
import { deviceLocation } from "../hub/location";
import { useOffline } from "@/src/shell/OfflineBanner";
import { useLowData } from "../../settings/lowData";
import { useRecordLocationYes } from "./consent";
import { ScreenBoundary } from "./ScreenBoundary";
import { useHardwareBack } from "./hardwareBack";
import { areaCounts, areaPlaces, effectiveScreen, visible, withoutLooking } from "./derive";
import {
  ExploreArea, ExploreEmpty, ExploreError, ExploreFilters, ExploreFiltered, ExploreHome, ExploreLoading, ExploreLowData, ExploreMap, ExploreMapEmpty,
  ExploreMapOffline, ExploreMapPin, ExploreOffline, ExploreSearch, ExploreSearchEmpty, LocationConsent,
} from "./screens";

const NOW = new Date(EXPLORE_NOW);
const openCount = (rows: ReadonlyArray<{ openUntil: string | null }>) => rows.filter((p) => p.openUntil !== null).length;

export function ExploreV3({ initial, now = NOW }: { initial?: V3State; now?: Date }) {
  const router = useRouter();
  const [state, setState] = useState<V3State>(() => initial ?? parseV3({}));
  // The filters sheet works on a copy of the chips until Show results.
  const [draft, setDraft] = useState<string[]>([]);
  // Allow records a yes to C-LOC first (signed in), then asks the phone. A failed save asks nothing and says so.
  const recordYes = useRecordLocationYes();
  const [consentNote, setConsentNote] = useState<string | null>(null);
  const asking = useRef(false);   // a second tap while the first Allow is still saving or asking does nothing
  const allow = async () => {
    if (asking.current) return;
    asking.current = true;
    try {
      setConsentNote(null);
      if (!(await recordYes())) { setConsentNote("We couldn't save that. Try again in a moment."); return; }
      go({ type: (await deviceLocation.ask()) ? "allow-location" : "not-now" });
    } finally {
      asking.current = false;
    }
  };

  const go = (a: Action) => {
    const next = step(state, a);
    // The two exits: stay where we are, and open the app's own page.
    if (next.screen === "event") { router.push(`/event/${encodeURIComponent(a.type === "open-event" ? a.id : state.pin ?? "")}` as never); return; }
    if (next.screen === "place") { router.push(`/place/${encodeURIComponent(state.pin ?? "")}?from=map` as never); return; }
    if (next.screen === "me-low-data") { router.push(nav.settings() as never); return; }
    if (next.screen === "filters") setDraft(state.chips);
    setState(next);
  };

  // The one low-data switch (Settings) counts, as well as an address that says so.
  const lowOn = useLowData();
  const lowData = state.lowData || lowOn;
  const { area, chips, located } = state;
  // No internet: the lists and the map become the offline screens (saved places only); back online, the asked screen returns.
  const offline = useOffline();
  const screen = screenWhenOffline(effectiveScreen(state), offline);
  const areaRows = areaPlaces(area, chips);
  const onPlace = (id: string) => go({ type: "pin", id });
  // A saved place tapped offline opens its own page (the map is not there to show it on).
  const onEvent = (id: string) => go({ type: "open-event", id });
  // On the map a pin is a place or, as a rounded square, an event that has not started (T25).
  const onMapPin = (id: string) => (EXPLORE_EVENTS.some((e) => e.id === id) ? onEvent(id) : onPlace(id));
  const mapPins = (rows: readonly { id: string; name: string }[]) => [
    ...rows.map((p) => ({ id: p.id, label: p.name, kind: "place" as const })),
    ...liveEvents(now).filter((e) => rows.some((p) => p.id === e.placeId)).map((e) => ({ id: e.id, label: e.title, kind: "event" as const })),
  ];
  const openSaved = (id: string) => router.push(`/place/${encodeURIComponent(id)}?from=saved` as never);
  const back = () => go({ type: "back" });
  // Android's back button: one step up, like the on-screen Back; at the home (or the offline home) the app has it.
  useHardwareBack(() => {
    // The home (stored or, offline, drawn) is the app's to handle; anything else goes up one step.
    if (state.screen === "explore" || screen === "explore-offline") return false;
    back();
    return true;
  });

  const draw = (): ReactNode => {
    switch (screen) {
      case "explore":
        return <ExploreHome areas={EXPLORE_AREAS} chosenArea={area} shelves={EXPLORE_SHELVES} places={EXPLORE_PLACES} now={now}
          onMap={() => go({ type: "map" })} onSearch={() => go({ type: "search" })} onArea={(a) => go({ type: "area", area: a })} onPlace={onPlace} onEvent={onEvent}
          onChip={(c) => go(c === "Filters" ? { type: "filters" } : { type: "chip", chip: c })} />;
      case "explore-filtered": {
        const rows = visible(null, chips);
        return <ExploreFiltered lowData={lowData} chips={chips} rows={rows} now={now} located={located} onBack={back} onReset={() => go({ type: "reset" })} onMap={() => go({ type: "map" })} onPlace={onPlace} />;
      }
      case "explore-area":
        return <ExploreArea lowData={lowData} area={area} areaChips={AREA_CHIPS} rows={areaRows} openNow={openCount(areaRows)} now={now} located={located}
          onBack={back} onMap={() => go({ type: "map" })} onArea={(a) => go({ type: "area", area: a })} onPlace={onPlace} />;
      case "explore-map":
        return <ExploreMap pins={mapPins(areaRows)} openNow={openCount(areaRows)} firstRow={areaRows[0]!} now={now} located={located} lowData={lowData} chips={chips}
          onChip={(c) => setState((s) => ({ ...s, chips: s.chips.includes(c) ? s.chips.filter((x) => x !== c) : [...s.chips, c] }))}
          onBack={back} onList={() => go({ type: "list" })} onPin={onMapPin} onLocate={() => go({ type: "locate" })} />;
      case "explore-map-pin": {
        const place = EXPLORE_PLACES.find((p) => p.id === state.pin) ?? areaRows[0] ?? areaPlaces(area)[0];
        if (!place) return <ExploreError area={area} areaChips={AREA_CHIPS} onBack={back} onArea={(a) => go({ type: "area", area: a })} onTryAgain={() => go({ type: "retry" })} onAllAreas={() => go({ type: "all-areas" })} />;
        return <ExploreMapPin place={place} now={now} located={located} lowData={lowData} onBack={back} onOpen={() => go({ type: "open-place" })} />;
      }
      case "explore-empty":
        return <ExploreEmpty area={area} chips={chips} areas={areaCounts(chips)} words={chipWords(chips)} onBack={back}
          onDropChip={(c) => go({ type: "drop", chip: c })} onShowArea={(a) => go({ type: "show-area", area: a })} onOpenMap={() => go({ type: "map" })} />;
      case "explore-map-empty":
        return <ExploreMapEmpty area={area} areas={areaCounts(chips)} words={chipWords(chips)} onBack={back} onShowArea={(a) => go({ type: "show-area-map", area: a })} />;
      case "explore-offline":
        return <ExploreOffline saved={SAVED_LIST} onMap={() => go({ type: "map" })} onPlace={openSaved} />;
      case "explore-map-offline":
        return <ExploreMapOffline saved={SAVED_LIST} onBack={back} onTryAgain={() => go({ type: "retry" })} onPlace={openSaved} />;
      case "explore-error":
        return <ExploreError area={area} areaChips={AREA_CHIPS} onBack={back} onArea={(a) => go({ type: "area", area: a })} onTryAgain={() => go({ type: "retry" })} onAllAreas={() => go({ type: "all-areas" })} />;
      case "low-data":
        return <ExploreLowData rows={areaPlaces(area, chips)} now={now} located={located} onChange={() => go({ type: "change-low-data" })} onMap={() => go({ type: "map" })} onPlace={onPlace} />;
      case "search":
      case "search-empty": {
        const q = state.q ?? "";
        const result = searchExplore(q, { everyday: state.everyday });
        const common = {
          q, result, onSubmit: (v: string) => go({ type: "search-submit", q: v }), onCancel: () => go({ type: "back" }),
          onRemove: (chip: string) => go({ type: "search-submit", q: withoutLooking(q, chip) }),
        };
        return screen === "search"
          ? <ExploreSearch key={q} {...common} now={now} located={located} everyday={state.everyday} onToggleEveryday={() => go({ type: "toggle-everyday" })} onPlace={onPlace} />
          : <ExploreSearchEmpty key={q} {...common} area={area} everyday={state.everyday} onToggleEveryday={() => go({ type: "toggle-everyday" })} onSearchArea={(a) => go({ type: "area", area: a })} />;
      }
      case "filters":
        return <ExploreFilters chips={draft} onBack={back}
          onToggle={(c) => setDraft((d) => (d.includes(c) ? d.filter((x) => x !== c) : [...d, c]))}
          onApply={() => go({ type: "set-chips", chips: draft })} onClear={() => go({ type: "set-chips", chips: [] })} />;
      case "location-consent":
        return <LocationConsent note={consentNote} onAllow={() => { void allow(); }} onNotNow={() => { setConsentNote(null); go({ type: "not-now" }); }} />;
      default:
        return <ExploreLoading />;
    }
  };
  // A screen that fails to draw shows the Explore error screen; Try again draws it anew.
  return (
    <ScreenBoundary resetKey={`${screen}|${area}|${chips.join(",")}|${state.pin ?? ""}|${state.q ?? ""}`}
      fallback={(retry) => <ExploreError area={area} areaChips={AREA_CHIPS} onBack={back} onArea={(a) => go({ type: "area", area: a })} onTryAgain={retry} onAllAreas={() => go({ type: "all-areas" })} />}>
      <Draw render={draw} />
    </ScreenBoundary>
  );
}

function Draw({ render }: { render: () => ReactNode }) {
  return <>{render()}</>;
}

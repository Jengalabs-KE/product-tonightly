// PF21 (U1): the phone's full-data screens as routes (app/u1/*). All of them are behind
// EXPO_PUBLIC_U1=fixtures, on the made-up fixture, until a live route serves the same shapes.
import { u1Places } from "@tonightly/contracts/u1-fixture";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Linking } from "react-native";
import { FreedAlertRow } from "@/src/features/alerts/FreedAlert";
import { NEW_PLAN_PATH } from "@/src/features/plan/screens/Plans";
import { useLowData } from "@/src/features/settings/lowData";
import { useU1 } from "./data";
import { EventView, EventsView, eventChipOf } from "./EventViews";
import { U1Gate, U1Loading, U1Page } from "./parts";
import { PlacePhotosView, PlaceSourcesView, PlaceView } from "./PlaceViews";
import { SourcesView } from "./SourcesView";
import { TrendWhyView, TrendingView } from "./TrendingViews";

type Params = { state?: string; placeId?: string; eventId?: string; chip?: string; area?: string };

/** The params, and a route builder that keeps the board scenario while moving between screens. */
function useNav() {
  const params = useLocalSearchParams() as Params;
  const router = useRouter();
  const q = params.state ? `?state=${encodeURIComponent(params.state)}` : "";
  const go = (path: string) => router.push(`${path}${q}` as never);
  return {
    params, router, go,
    place: (id: string) => go(`/u1/places/${encodeURIComponent(id)}`),
    back: (fallback: string) => (router.canGoBack() ? router.back() : router.replace(fallback as never)),
    explore: () => router.push("/explore" as never),
  };
}

export function TrendingRoute() {
  const nav = useNav();
  const { data, now, reload } = useU1(nav.params.state);
  const [area, setArea] = useState<string | null>(nav.params.area ?? null);
  return (
    <U1Gate>
      <U1Page title="Trending in Nairobi" testID="u1-trending">
        {!data ? <U1Loading /> : (
          <TrendingView data={data} area={area} now={now} onArea={setArea} onReload={reload} onExplore={nav.explore}
            onOpen={(id) => nav.go(`/u1/trending/${encodeURIComponent(id)}`)} onEvents={() => nav.go("/u1/events")} onSources={() => nav.go("/u1/sources")} />
        )}
      </U1Page>
    </U1Gate>
  );
}

export function TrendWhyRoute() {
  const nav = useNav();
  const { data, now, reload } = useU1(nav.params.state);
  return (
    <U1Gate>
      <U1Page title="Why it's trending" testID="u1-trending-why">
        {!data ? <U1Loading /> : (
          <TrendWhyView data={data} placeId={nav.params.placeId ?? ""} now={now} onPlace={nav.place} onTrending={() => nav.go("/u1/trending")} onExplore={nav.explore} onReload={reload} />
        )}
      </U1Page>
    </U1Gate>
  );
}

export function PlaceRoute() {
  const nav = useNav();
  const { data, now, reload } = useU1(nav.params.state);
  const lowData = useLowData();
  const id = nav.params.placeId ?? "";
  // The error state keeps the name the list already showed.
  const name = u1Places(now).find((p) => p.id === id)?.name ?? null;
  return (
    <U1Gate>
      <U1Page title={name ?? "Place"} testID="u1-place">
        {!data ? <U1Loading /> : (
          <PlaceView data={data} placeId={id} now={now} lowData={lowData} knownName={name} onReload={reload} onBack={() => nav.back("/u1/trending")}
            onPhotos={() => nav.go(`/u1/places/${encodeURIComponent(id)}/photos`)} onSources={() => nav.go(`/u1/places/${encodeURIComponent(id)}/sources`)}
            onEvent={(e) => nav.go(`/u1/events/${encodeURIComponent(e)}`)} onPlan={() => nav.router.push(NEW_PLAN_PATH as never)} onAsk={() => nav.router.push("/ask" as never)}
            onDirections={(p) => void Linking.openURL(`https://www.openstreetmap.org/search?query=${encodeURIComponent(`${p.name}, ${p.area}, Nairobi`)}`).catch(() => undefined)}
            onLowData={() => nav.router.push("/me" as never)} alert={<FreedAlertRow target={{ kind: "table", placeId: id }} name={name ?? ""} />} />
        )}
      </U1Page>
    </U1Gate>
  );
}

export function PlaceSourcesRoute() {
  const nav = useNav();
  const { data, now, reload } = useU1(nav.params.state);
  return (
    <U1Gate>
      <U1Page title="Where this comes from" testID="u1-place-sources">
        {!data ? <U1Loading /> : <PlaceSourcesView data={data} placeId={nav.params.placeId ?? ""} now={now} onReload={reload} onBack={() => nav.back("/u1/trending")} onAllSources={() => nav.go("/u1/sources")} />}
      </U1Page>
    </U1Gate>
  );
}

export function PlacePhotosRoute() {
  const nav = useNav();
  const { data, now, reload } = useU1(nav.params.state);
  const lowData = useLowData();
  return (
    <U1Gate>
      <U1Page title="Photos" testID="u1-place-photos">
        {!data ? <U1Loading /> : <PlacePhotosView data={data} placeId={nav.params.placeId ?? ""} now={now} lowData={lowData} onReload={reload} onBack={() => nav.back("/u1/trending")} />}
      </U1Page>
    </U1Gate>
  );
}

export function EventsRoute() {
  const nav = useNav();
  const { data, now, reload } = useU1(nav.params.state);
  const [chip, setChip] = useState(() => eventChipOf(nav.params.chip));
  return (
    <U1Gate>
      <U1Page title="What's on" testID="u1-events">
        {!data ? <U1Loading /> : (
          <EventsView data={data} chip={chip} now={now} onChip={setChip} onReload={reload} onOpen={(id) => nav.go(`/u1/events/${encodeURIComponent(id)}`)}
            onPlaces={() => nav.go("/u1/trending")} onSources={() => nav.go("/u1/sources")} />
        )}
      </U1Page>
    </U1Gate>
  );
}

export function EventRoute() {
  const nav = useNav();
  const { data, now, reload } = useU1(nav.params.state);
  return (
    <U1Gate>
      <U1Page title="Event" testID="u1-event">
        {!data ? <U1Loading /> : <EventView data={data} eventId={nav.params.eventId ?? ""} now={now} onBack={() => nav.back("/u1/events")} onPlace={nav.place} onPlan={() => nav.router.push(NEW_PLAN_PATH as never)} onReload={reload} />}
      </U1Page>
    </U1Gate>
  );
}

export function SourcesRoute() {
  const nav = useNav();
  const { data, reload } = useU1(nav.params.state);
  return (
    <U1Gate>
      <U1Page title="Where the data comes from" testID="u1-sources">
        {!data ? <U1Loading /> : <SourcesView data={data} onReload={reload} />}
      </U1Page>
    </U1Gate>
  );
}

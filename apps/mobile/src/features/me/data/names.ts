import { ApiCallError, type Client } from "@tonightly/contracts";
import type { ArtKind } from "@tonightly/ui-native";
import { useEffect, useSyncExternalStore } from "react";
import { forgetWithPerson } from "@/src/shell/personMemory";
import { useApi, useSaidUnder18 } from "@/src/shell/Shell";
import { thingArt } from "../../thing/words";
import { artFor } from "../ui";

export type TargetRef = { kind: "place" | "event" | "activity"; id: string };
export type TargetInfo = { name: string; art: ArtKind; meta: string | null };

/**
 * Names of places, events and things to do (Takes and saves carry only IDs), shared by every screen for the app
 * session. A lookup is started once and never cancelled by one screen leaving; every screen showing
 * that name updates when it arrives. Only a place that is really gone (404) is remembered as gone;
 * a network failure is tried again next time. Names are kept apart for someone who says they are under 18:
 * the API gives them no 18+ place.
 */
const cache = new Map<string, TargetInfo | null>();
const inFlight = new Set<string>();
const listeners = new Set<() => void>();
let version = 0;
const changed = () => {
  version++;
  listeners.forEach((l) => l());
};
const YOUNG = "u18:";
const key = (t: TargetRef, young: boolean) => `${young ? YOUNG : ""}${t.kind}:${t.id}`;

async function lookUp(api: Client, k: string): Promise<void> {
  const [kind, id] = k.replace(YOUNG, "").split(":") as [TargetRef["kind"], string];
  try {
    if (kind === "place") {
      const { place } = await api.call("getPlace", { params: { placeId: id } });
      cache.set(k, { name: place.name, art: artFor(place.category, place.subcategory), meta: place.subcategory });
    } else if (kind === "activity") {
      const { activity } = await api.call("getActivity", { params: { activityId: id } });
      cache.set(k, { name: activity.title, art: thingArt(activity.kind), meta: activity.placeName ?? activity.areaName });
    } else {
      const { event } = await api.call("getEvent", { params: { eventId: id } });
      cache.set(k, { name: event.title, art: artFor(event.category), meta: event.venueText });
    }
  } catch (e) {
    if (e instanceof ApiCallError && e.status === 404) cache.set(k, null);
  } finally {
    inFlight.delete(k);
    changed();
  }
}

/** Starts lookups for the names not known yet, at most 8 at a time across the app. */
function want(api: Client, keys: string[]): void {
  const todo = keys.filter((k) => !cache.has(k) && !inFlight.has(k));
  for (const k of todo) inFlight.add(k);
  void (async () => {
    for (let i = 0; i < todo.length; i += 8) await Promise.all(todo.slice(i, i + 8).map((k) => lookUp(api, k)));
  })();
}

export function useTargetNames(targets: TargetRef[]): Map<string, TargetInfo | null> {
  const api = useApi();
  const young = useSaidUnder18();
  const keys = [...new Set(targets.map((t) => key(t, young)))];
  const joined = keys.join(",");
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => version,
    () => version,
  );
  useEffect(() => {
    if (joined) want(api, joined.split(","));
  }, [joined, api]);
  return new Map(targets.map((t) => [`${t.kind}:${t.id}`, cache.get(key(t, young)) ?? null]));
}

export function targetOf(t: { target: { kind: "place"; placeId: string } | { kind: "event"; eventId: string } }): TargetRef {
  return t.target.kind === "place" ? { kind: "place", id: t.target.placeId } : { kind: "event", id: t.target.eventId };
}

/** Forget cached names: which ones are here says what a person looked at. */
export function clearNameCache(): void {
  cache.clear();
  inFlight.clear();
  changed();
}
forgetWithPerson(clearNameCache);

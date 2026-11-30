import { ApiCallError } from "@tonightly/contracts";
import { useEffect, useState } from "react";
import { useApi } from "@/src/shell/Shell";
import { artFor } from "../ui";
import type { ArtKind } from "@tonightly/ui-native";

export type TargetRef = { kind: "place" | "event"; id: string };
export type TargetInfo = { name: string; art: ArtKind; meta: string | null };

/** Names already looked up in this app session (places and events change rarely); null = gone (404). */
const cache = new Map<string, TargetInfo | null>();
/** Lookups under way, so a re-render never fetches the same one twice. */
const inFlight = new Set<string>();
const key = (t: TargetRef) => `${t.kind}:${t.id}`;

/**
 * Names and illustrations for a list of places and events (Takes and saves carry only IDs).
 * At most 8 lookups at a time; a missing one shows as "A place" rather than failing the list.
 */
export function useTargetNames(targets: TargetRef[]): Map<string, TargetInfo | null> {
  const api = useApi();
  const [, setTick] = useState(0);
  const want = [...new Set(targets.map(key))].filter((k) => !cache.has(k) && !inFlight.has(k)).join(",");
  useEffect(() => {
    if (!want) return;
    let live = true;
    const todo = want.split(",");
    for (const k of todo) inFlight.add(k);
    void (async () => {
      for (let i = 0; i < todo.length; i += 8) {
        await Promise.all(todo.slice(i, i + 8).map(async (k) => {
          const [kind, id] = k.split(":") as ["place" | "event", string];
          try {
            if (kind === "place") {
              const { place } = await api.call("getPlace", { params: { placeId: id } });
              cache.set(k, { name: place.name, art: artFor(place.category, place.subcategory), meta: place.subcategory });
            } else {
              const { event } = await api.call("getEvent", { params: { eventId: id } });
              cache.set(k, { name: event.title, art: artFor(event.category), meta: event.venueText });
            }
          } catch (e) {
            // Only a place that is really gone is remembered as gone; a network error tries again later.
            if (e instanceof ApiCallError && e.status === 404) cache.set(k, null);
          } finally {
            inFlight.delete(k);
          }
        }));
        if (live) setTick((n) => n + 1);
      }
    })();
    return () => {
      live = false;
    };
  }, [want, api]);
  return new Map(targets.map((t) => [key(t), cache.get(key(t)) ?? null]));
}

export function targetOf(t: { target: { kind: "place"; placeId: string } | { kind: "event"; eventId: string } }): TargetRef {
  return t.target.kind === "place" ? { kind: "place", id: t.target.placeId } : { kind: "event", id: t.target.eventId };
}

/** Forget cached names (tests). */
export function clearNameCache(): void {
  cache.clear();
  inFlight.clear();
}

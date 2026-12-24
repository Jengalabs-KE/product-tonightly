// "Where" lines for event cards: the venue's name and area. The event card in the contract has a
// place id but no name; until it does (STATUS.md, route request) the names come from getPlace,
// asked with sharedServerApi, for the few events on a page.
import type { Client } from "@tonightly/contracts";
import { areaNameAt } from "./areas";
import { joinMeta, kindLabel } from "./format";

export async function eventWheres(api: Client, events: Array<{ id: string; placeId: string | null; venueText: string | null; category: string }>): Promise<Map<string, string>> {
  const ids = [...new Set(events.map((e) => e.placeId).filter((x): x is string => !!x))].slice(0, 24);
  const places = new Map<string, { name: string; location: { lat: number; lng: number } }>();
  await Promise.all(
    ids.map((id) =>
      api.call("getPlace", { params: { placeId: id } }).then(
        (r) => places.set(id, r.place),
        () => undefined,
      ),
    ),
  );
  const out = new Map<string, string>();
  for (const e of events) {
    const p = e.placeId ? places.get(e.placeId) : undefined;
    out.set(e.id, p ? joinMeta([p.name, areaNameAt(p.location)]) : e.venueText ?? kindLabel(e.category, null));
  }
  return out;
}

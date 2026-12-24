// Share card image for an event page (linked from its Open Graph tags).
import { calledOffWord, clock, dayLabel, joinMeta } from "@/src/consumer/lib/format";
import { orNotFound, serverApi } from "@/src/consumer/lib/server-api";
import { shareCard, siteShareCard } from "@/src/consumer/lib/share-card";

export const revalidate = 300;

export async function GET(_req: Request, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const r = /^[0-9a-f-]{36}$/i.test(eventId) ? await orNotFound(serverApi(300, { forViewer: false }).call("getEvent", { params: { eventId } })).catch(() => null) : null;
  if (!r) return siteShareCard();
  const e = r.event;
  const venue = e.placeId ? (await orNotFound(serverApi(3600, { forViewer: false }).call("getPlace", { params: { placeId: e.placeId } })).catch(() => null))?.place.name : null;
  const off = calledOffWord(e.status);
  const day = dayLabel(e.startsAt);
  return shareCard({ over: joinMeta([off, off ? `was ${day}` : day, clock(e.startsAt)]), title: off ? `${off}: ${e.title}` : e.title, line: venue ?? e.venueText ?? "In Nairobi", noFooter: !!off });
}

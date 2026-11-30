// Share card image for an event page (linked from its Open Graph tags).
import { clock, dayLabel, joinMeta } from "@/src/consumer/lib/format";
import { orNotFound, serverApi } from "@/src/consumer/lib/server-api";
import { shareCard } from "@/src/consumer/lib/share-card";

export const revalidate = 3600;

export async function GET(_req: Request, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const r = /^[0-9a-f-]{36}$/i.test(eventId) ? await orNotFound(serverApi(3600).call("getEvent", { params: { eventId } })).catch(() => null) : null;
  if (!r) return shareCard({ over: "Nairobi", title: "What's on tonight?", line: "Find an event and decide together." });
  const e = r.event;
  const venue = e.placeId ? (await orNotFound(serverApi(3600).call("getPlace", { params: { placeId: e.placeId } })).catch(() => null))?.place.name : null;
  return shareCard({ over: joinMeta([dayLabel(e.startsAt), clock(e.startsAt)]), title: e.title, line: venue ?? e.venueText ?? "In Nairobi" });
}

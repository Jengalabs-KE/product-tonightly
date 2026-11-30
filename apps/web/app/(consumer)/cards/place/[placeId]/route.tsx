// Share card image for a place page (linked from its Open Graph tags).
import { areaNameAt } from "@/src/consumer/lib/areas";
import { categoryName, joinMeta, kindLabel, priceLine } from "@/src/consumer/lib/format";
import { orNotFound, serverApi } from "@/src/consumer/lib/server-api";
import { shareCard } from "@/src/consumer/lib/share-card";

export const revalidate = 3600;

export async function GET(_req: Request, { params }: { params: Promise<{ placeId: string }> }) {
  const { placeId } = await params;
  const r = /^[0-9a-f-]{36}$/i.test(placeId) ? await orNotFound(serverApi(3600).call("getPlace", { params: { placeId } })).catch(() => null) : null;
  if (!r) return shareCard({ over: "Nairobi", title: "What's on tonight?", line: "Find a place and decide together." });
  const p = r.place;
  return shareCard({ over: joinMeta([categoryName(p.category), areaNameAt(p.location) ?? "Nairobi"]), title: p.name, line: joinMeta([kindLabel(p.category, p.subcategory), priceLine(p)]) || "On Tonightly" });
}

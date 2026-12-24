// Share card image for a place page (linked from its Open Graph tags).
import { placeOverline } from "@/app/(guest)/_og/text";
import { areaNameAt } from "@/src/consumer/lib/areas";
import { joinMeta, kindLabel, priceLine } from "@/src/consumer/lib/format";
import { orNotFound, serverApi } from "@/src/consumer/lib/server-api";
import { shareCard, siteShareCard } from "@/src/consumer/lib/share-card";

export const revalidate = 3600;

export async function GET(_req: Request, { params }: { params: Promise<{ placeId: string }> }) {
  const { placeId } = await params;
  const r = /^[0-9a-f-]{36}$/i.test(placeId) ? await orNotFound(serverApi(3600, { forViewer: false }).call("getPlace", { params: { placeId } })).catch(() => null) : null;
  if (!r) return siteShareCard();
  const p = r.place;
  return shareCard({ over: placeOverline(areaNameAt(p.location)), title: p.name, line: joinMeta([kindLabel(p.category, p.subcategory), priceLine(p)]) || "On Plansy" });
}

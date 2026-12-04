// The default share card, for pages without their own (home, explore, events).
import { siteShareCard } from "@/src/consumer/lib/share-card";

export const revalidate = 86400;

export async function GET() {
  return siteShareCard();
}

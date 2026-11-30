// The default share card, for pages without their own (home, explore, events).
import { shareCard } from "@/src/consumer/lib/share-card";

export const revalidate = 86400;

export async function GET() {
  return shareCard({ over: "Nairobi", title: "What's on tonight?", line: "Find a place, vote with your crew, go." });
}

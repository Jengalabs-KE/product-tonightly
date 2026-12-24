import type { Metadata } from "next";
import { RequireSignIn } from "@/src/consumer/session/RequireSignIn";
import { SeenFeedPage } from "./_components/SeenPages";

export const metadata: Metadata = { title: "Seen", robots: { index: false } };

export default function SeenPage() {
  return <RequireSignIn title="Sign in to see your people's Takes" body="Seen shows Takes from people you follow and your crews."><SeenFeedPage /></RequireSignIn>;
}

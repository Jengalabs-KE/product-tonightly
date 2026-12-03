import type { Metadata } from "next";
import { RequireSignIn } from "@/src/consumer/session/RequireSignIn";
import { FindFriendsPage } from "../_components/SeenPages";

export const metadata: Metadata = { title: "Find friends", robots: { index: false } };

export default function FindFriends() {
  return <RequireSignIn title="Sign in to find friends" body="Follow people from your crews and plans, or share your invite link."><FindFriendsPage /></RequireSignIn>;
}

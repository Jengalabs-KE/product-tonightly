import type { Metadata } from "next";
import { NotificationsScreen } from "./_parts/NotificationsScreen";
import { RequireSignIn } from "@/src/consumer/session/RequireSignIn";

export const metadata: Metadata = { title: "Notifications", robots: { index: false } };

export default function NotificationsPage() {
  return <RequireSignIn title="Sign in to choose your notifications" body="Your notification settings are tied to your account."><NotificationsScreen /></RequireSignIn>;
}

import type { Metadata } from "next";
import { Activity } from "@/src/consumer/activity/Activity";
import { NoAccountActivity } from "@/src/consumer/activity/NoAccountActivity";
import { RequireSignIn } from "@/src/consumer/session/RequireSignIn";

export const metadata: Metadata = { title: "Activity", robots: { index: false } };

export default function ActivityPage() {
  return (
    <RequireSignIn signedOut={<NoAccountActivity />}>
      <Activity />
    </RequireSignIn>
  );
}

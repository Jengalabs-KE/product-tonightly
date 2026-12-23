import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { iDecideOn } from "@tonightly/contracts";
import { AskGroup } from "@/src/consumer/plan/AskGroup";
import { RequireSignIn } from "@/src/consumer/session/RequireSignIn";

export const metadata: Metadata = { title: "Ask the group", robots: { index: false } };
// The switch (I_DECIDE) is read on each request, not when the site is built.
export const dynamic = "force-dynamic";

export default function AskGroupPage() {
  if (!iDecideOn(process.env)) notFound();
  return (
    <RequireSignIn title="Sign in to ask your group" body="Your friends answer from a link, with no app and no account. You need a phone number to make one.">
      <Suspense><AskGroup /></Suspense>
    </RequireSignIn>
  );
}

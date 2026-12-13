import type { Metadata } from "next";
import { Suspense } from "react";
import { RequireSignIn } from "@/src/consumer/session/RequireSignIn";
import { TakesFeed } from "./_components/TakesFeed";

export const metadata: Metadata = { title: "Takes", robots: { index: false } };

export default function TakesPage() {
  return (
    <RequireSignIn title="Sign in to see Takes from your people" body="Takes are short reviews from friends who went. Yours live here too.">
      <Suspense><TakesFeed /></Suspense>
    </RequireSignIn>
  );
}

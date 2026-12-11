import type { Metadata } from "next";
import { Suspense } from "react";
import { RequireSignIn } from "@/src/consumer/session/RequireSignIn";
import { Composer } from "../_components/Composer";

export const metadata: Metadata = { title: "Your Take", robots: { index: false } };

export default function NewTakePage() {
  return (
    <RequireSignIn title="Sign in to write a Take" body="Takes come from real people with a phone number, so friends can trust them.">
      <Suspense><Composer /></Suspense>
    </RequireSignIn>
  );
}

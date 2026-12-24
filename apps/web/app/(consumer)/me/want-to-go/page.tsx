import type { Metadata } from "next";
import { NoAccountMe } from "@/src/consumer/me/NoAccountMe";
import { WantToGo } from "@/src/consumer/me/WantToGo";
import { RequireSignIn } from "@/src/consumer/session/RequireSignIn";

export const metadata: Metadata = { title: "Want to go", robots: { index: false } };

export default function WantToGoPage() {
  return <RequireSignIn signedOut={<NoAccountMe />}><WantToGo /></RequireSignIn>;
}

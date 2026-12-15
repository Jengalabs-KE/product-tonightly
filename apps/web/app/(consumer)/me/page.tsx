import type { Metadata } from "next";
import { Me } from "@/src/consumer/me/Me";
import { NoAccountMe } from "@/src/consumer/me/NoAccountMe";
import { RequireSignIn } from "@/src/consumer/session/RequireSignIn";

export const metadata: Metadata = { title: "Me", robots: { index: false } };

export default function MePage() {
  return <RequireSignIn signedOut={<NoAccountMe />}><Me /></RequireSignIn>;
}

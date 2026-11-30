import type { Metadata } from "next";
import { Me } from "@/src/consumer/me/Me";
import { RequireSignIn } from "@/src/consumer/session/RequireSignIn";

export const metadata: Metadata = { title: "Me", robots: { index: false } };

export default function MePage() {
  return <RequireSignIn title="Sign in to see your profile" body="Your plans, saves and settings live with your account."><Me /></RequireSignIn>;
}

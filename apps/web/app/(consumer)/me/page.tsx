import type { Metadata } from "next";
import { MePage as MeOrSignIn } from "@/src/consumer/me/Me";

export const metadata: Metadata = { title: "Me", robots: { index: false } };

// Me works without an account too (team review 11.2): the look and low data, and a way in.
export default function MePage() {
  return <MeOrSignIn />;
}

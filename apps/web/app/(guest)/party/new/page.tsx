import type { Metadata } from "next";
import "@/src/consumer/consumer.css";
import { SessionProvider } from "@/src/consumer/session/SessionProvider";
import { SignInOver } from "@/src/consumer/session/SignInOver";
import { HostParty } from "../_components/NewParty";

export const metadata: Metadata = { title: "Host a party", robots: { index: false } };

/** <site>/party/new: host a party on the web (B31 createParty). Needs the app account (a member), not a guest. */
export default function NewPartyPage() {
  return (
    <SessionProvider>
      <SignInOver />
      <main id="main" className="c-main g-host">
        <HostParty />
      </main>
    </SessionProvider>
  );
}

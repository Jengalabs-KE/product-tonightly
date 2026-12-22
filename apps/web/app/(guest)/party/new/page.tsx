import type { Metadata } from "next";
import "@/src/consumer/consumer.css";
import { RequireSignIn } from "@/src/consumer/session/RequireSignIn";
import { SessionProvider } from "@/src/consumer/session/SessionProvider";
import { NewParty } from "../_components/NewParty";

export const metadata: Metadata = { title: "Host a party", robots: { index: false } };

/** <site>/party/new: host a party on the web (B31 createParty). Needs the app account (a member), not a guest. */
export default function NewPartyPage() {
  return (
    <SessionProvider>
      <main id="main" className="c-main g-host">
        <RequireSignIn title="Sign in to host a party" body="Guests RSVP from a link, no app needed. You just need a phone number to host one.">
          <NewParty />
        </RequireSignIn>
      </main>
    </SessionProvider>
  );
}

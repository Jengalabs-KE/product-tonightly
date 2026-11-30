"use client";
// Pages that need an account: a short sign-in prompt instead of an error.
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { CrewArt, Text } from "@tonightly/ui-web";
import { ButtonLink } from "../components/links";
import { useSession } from "./SessionProvider";

export function RequireSignIn({ children, title = "Sign in to see your plans", body = "Plans, votes and saves live with your account. It takes a phone number and a code." }: { children: ReactNode; title?: string; body?: string }) {
  const { state } = useSession();
  const path = usePathname() ?? "/";
  // The prompt only shows in the browser (the session loads there), so the full address, with
  // ?placeId= and the like, is known: signing in comes back to exactly this page.
  const here = typeof window === "undefined" ? path : window.location.pathname + window.location.search;
  if (state.status === "loading") return <div className="c-wrap" style={{ paddingTop: "3rem" }} aria-busy="true"><span className="tn-spinner tn-spinner-primary" aria-label="Loading" /></div>;
  if (state.status === "signed-out")
    return (
      <div className="c-wrap c-narrow c-center c-stack" style={{ paddingTop: "2.5rem", alignItems: "center", maxWidth: 480 }}>
        <CrewArt width={170} />
        <Text variant="title-2" as="h1">{title}</Text>
        <Text variant="body" color="text-2" as="p">{body}</Text>
        <ButtonLink href={`/sign-in?next=${encodeURIComponent(here)}`}>Sign in</ButtonLink>
      </div>
    );
  return <>{children}</>;
}

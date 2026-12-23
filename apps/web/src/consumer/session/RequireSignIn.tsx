"use client";
// Pages that need an account: the v3 account ask (prototype v3 "account-ask") instead of an error.
// Create account or Sign in, then straight back to this page. A page can show its own no-account
// view instead (Me shows what is kept in this browser).
import { lazy, Suspense, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { CrewArt, PageSkeleton, Text } from "@tonightly/ui-web";
import { ButtonLink } from "../components/links";
import { NameGate } from "./NameGate";
import { useSession } from "./SessionProvider";

// Loaded on demand; if it cannot be fetched, the page goes on without the question.
const AgeAsk = lazy(() => import("./AgeAsk").catch(() => ({ default: () => null })));

/** The sign-in links for an account ask, coming back to `here` afterwards. */
export function accountLinks(here: string): { create: string; signIn: string } {
  const n = encodeURIComponent(here);
  return { create: `/sign-in?mode=create&next=${n}`, signIn: `/sign-in?next=${n}` };
}

/** `extra` is a page's own way to go on without an account, between Create account and Sign in. */
export function AccountAsk({ title, body, here, extra }: { title: string; body: string; here: string; extra?: ReactNode }) {
  const l = accountLinks(here);
  return (
    <div className="c-wrap c-narrow c-center c-stack" data-testid="account-ask" style={{ paddingTop: "2.5rem", alignItems: "center", maxWidth: 480 }}>
      <CrewArt width={170} />
      <Text variant="title-2" as="h1">{title}</Text>
      <Text variant="body" color="text-2" as="p">{body}</Text>
      <ButtonLink href={l.create}>Create account</ButtonLink>
      {extra}
      <ButtonLink href={l.signIn} variant="secondary">Sign in</ButtonLink>
    </div>
  );
}

/** `askAge` (the plan pages) asks someone whose account has no 18 or older answer; nobody else sees anything. */
export function RequireSignIn({ children, askAge, title = "Plan this with friends?", body = "Plans, votes and bookings need an account. It takes a phone number and a code.", signedOut }: { children: ReactNode; askAge?: boolean; title?: string; body?: string; signedOut?: ReactNode }) {
  const { state, api, setMe } = useSession();
  const path = usePathname() ?? "/";
  // The prompt only shows in the browser (the session loads there), so the full address, with
  // ?placeId= and the like, is known: signing in comes back to exactly this page.
  const here = typeof window === "undefined" ? path : window.location.pathname + window.location.search;
  if (state.status === "loading") return <div className="c-wrap c-narrow" style={{ paddingTop: "1.5rem" }}><PageSkeleton /></div>;
  if (state.status === "signed-out") return signedOut ? <>{signedOut}</> : <AccountAsk title={title} body={body} here={here} />;
  return <><NameGate />{askAge && state.me.declared18Plus === false ? <Suspense><AgeAsk userId={state.me.id} call={api.call} onMe={setMe} /></Suspense> : null}{children}</>;
}

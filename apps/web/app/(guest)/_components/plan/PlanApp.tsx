"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button, Notice, Text } from "@tonightly/ui-web";
import type { PlanPreview } from "../../_lib/server";
import dynamic from "next/dynamic";
import { clearSession, readSession } from "../../_lib/store";
import { errorCode, errorText } from "../../_lib/errors";
import { formatWhen, people, planTitle } from "../../_lib/format";
import { Hero, Shell } from "../Shell";
import { reminderAnswer, remindersConsent, SignIn, type SignInResult } from "../SignIn";
import { browserStore, markSeen, seen } from "../../_lib/prompt";
import { LinkGone } from "../LinkGone";
import { useLinkTerms } from "../useLinkTerms";
import { HeroSkeleton, PlanCardSkeleton } from "../Skeleton";

const loadHome = () => import("./PlanHome");
/** W3 loads after the first screen: the guest is typing their name meanwhile. */
const PlanHome = dynamic(() => loadHome().then((m) => m.PlanHome), {
  loading: () => (
    <Shell>
      <HeroSkeleton />
      <PlanCardSkeleton label="Opening the plan…" />
    </Shell>
  ),
});
const call: typeof import("../../_lib/api").call = async (name, req) => (await import("../../_lib/api")).call(name, req);

type Phase =
  | { kind: "signin" }
  | { kind: "joining" }
  | { kind: "waiting" }
  | { kind: "home"; planId: string }
  | { kind: "blocked"; title: string; body: string; canRetry?: boolean; home?: boolean }
  /** No preview and not a member: the link has ended for this person. */
  | { kind: "gone" }
  /** Signed in from an earlier plan: one tap to join this one. */
  | { kind: "confirm"; firstName: string | null };

const WAIT_POLL_MS = 15_000;

/** W1 to W3: the share link, sign-in, the approval wait, then the light plan home. */
export function PlanApp({ code, preview, gone }: { code: string; preview: PlanPreview | null; gone?: "expired" | "unavailable" }) {
  const [phase, setPhase] = useState<Phase>({ kind: "signin" });
  const [showSignIn, setShowSignIn] = useState(preview?.joinable ?? false);
  const busy = useRef(false);
  const terms = useLinkTerms(<PlanCardSkeleton label="Opening the plan…" />);

  const organiser = preview?.organiserFirstName ?? "the organiser";

  const join = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    void loadHome().catch(() => undefined); // in hand by the time the join answers, so the invite stays put
    try {
      const r = await call("joinPlan", { body: { linkCode: code } });
      const who = readSession()?.userId;
      if (who) markSeen("joined", `${who}:${code}`, browserStore());
      setPhase(r.joinApproved ? { kind: "home", planId: r.planId } : { kind: "waiting" });
    } catch (e) {
      const c = errorCode(e);
      if (c === "unauthorised" || c === "session_ended") {
        clearSession();
        setPhase({ kind: "signin" });
      } else if (!preview && (c === "plan_closed" || c === "not_found" || c === "forbidden" || c === "plan_full" || c === "bad_request")) {
        // No preview means the link is closed: a non-member gets the same "expired" as everyone (no hints).
        setPhase({ kind: "gone" });
      } else if (c === "plan_closed") {
        setPhase({ kind: "blocked", title: "This plan is already decided", body: `Ask ${organiser} to add you, or start your own plan in the app.` });
      } else if (c === "plan_full") {
        setPhase({ kind: "blocked", title: "This plan is full", body: `${errorText(e)} Ask ${organiser} if there's room.` });
      } else if (c === "not_found") {
        setPhase({ kind: "blocked", title: "This link has expired.", body: "Ask whoever sent it for a new one.", home: true });
      } else if (c === "forbidden") {
        setPhase({ kind: "blocked", title: "You can't join with this link", body: errorText(e) });
      } else {
        setPhase({ kind: "blocked", title: "We couldn't open the plan", body: errorText(e), canRetry: true });
      }
    } finally {
      busy.current = false;
    }
  }, [code, organiser, preview]);

  // Signed in already. Go straight in only where joining cannot add a new membership: a Plan this
  // browser joined before, or a closed link (the API then only lets existing members back in).
  // Anyone else taps "Join" first, so opening a link never signs a person up by itself.
  useEffect(() => {
    const s = terms.ready ? readSession() : null;
    if (!s) return;
    // Closed link: the API cannot add anyone new, only let members back in. An outage is not that.
    const known = gone === "expired" || (!!preview && seen("joined", `${s.userId}:${code}`, browserStore()));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the session lives in browser storage, outside React; the server render cannot know it
    setPhase(known ? { kind: "joining" } : { kind: "confirm", firstName: s.firstName });
    if (known) void join();
  }, [terms.ready, join, code, preview, gone]);

  // Waiting for the organiser: asking again is safe (joining twice returns the same membership).
  useEffect(() => {
    if (phase.kind !== "waiting") return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void join();
    }, WAIT_POLL_MS);
    return () => clearInterval(t);
  }, [phase.kind, join]);

  async function onSignedIn(r: SignInResult) {
    // The reminders box: "yes" when ticked; "no" only for a new account (see reminderAnswer).
    // A failure here must not stop the join.
    const answer = reminderAnswer(r);
    if (answer !== null) void call("recordConsent", { body: remindersConsent(answer) }).catch(() => undefined);
    setPhase({ kind: "joining" });
    await join();
  }

  async function signOutHere() {
    await call("signOut").catch(() => undefined);
    clearSession();
    setPhase({ kind: "signin" });
  }

  // The invite card stays put while the plan home loads under it.
  const invite = preview ? (
    <Hero
      overline={`${preview.organiserFirstName ?? "Someone"} invited you to`}
      organiser={preview.organiserFirstName ?? "Someone"}
      title={planTitle(preview.title, preview.occasion)}
      when={formatWhen(preview.planDate, preview.proposedWindow)}
      count={people(preview.memberCount)}
    />
  ) : null;

  if (phase.kind === "home") return <PlanHome planId={phase.planId} invite={invite} onSignedOut={() => setPhase({ kind: "signin" })} />;

  if (terms.card) return <Shell>{preview ? null : <h1 className="tn-sr">Your plan</h1>}{invite}{terms.card}</Shell>;

  // No preview: the link is closed to newcomers. Members signed in here were let through above.
  if (!preview && (phase.kind === "gone" || (phase.kind === "signin" && !showSignIn)))
    return <LinkGone reason={phase.kind === "gone" ? "expired" : gone ?? "expired"} onMember={() => { setPhase({ kind: "signin" }); setShowSignIn(true); }} />;

  const closed = !preview?.joinable;

  return (
    <Shell>
      {!preview ? <h1 className="tn-sr">Your plan</h1> : null}
      {invite ?? (phase.kind === "joining" ? <HeroSkeleton /> : null)}

      {phase.kind === "confirm" ? (
        <section className="g-card" aria-labelledby="g-confirm-title">
          <Text variant="title-3" as="h2" id="g-confirm-title">Join as {phase.firstName ?? "you"}?</Text>
          <Text as="p" color="text-2" className="g-gap-xs">You&apos;re signed in on this browser from another plan.</Text>
          <div className="g-row g-gap-md">
            <Button onClick={() => { setPhase({ kind: "joining" }); void join(); }}>Join the plan</Button>
            <Button variant="ghost" onClick={() => { void signOutHere(); }}>Not you? Sign out</Button>
          </div>
        </section>
      ) : phase.kind === "joining" ? (
        <PlanCardSkeleton label="Opening the plan…" />
      ) : phase.kind === "waiting" ? (
        <section className="g-card" aria-live="polite">
          <Text variant="title-3" as="h2">Almost in</Text>
          <Text as="p" color="text-2" className="g-gap-xs">
            {organiser} lets each person in on this plan. We&apos;ll open it here as soon as they do. You can close this
            page and tap the link again later.
          </Text>
        </section>
      ) : phase.kind === "blocked" ? (
        <section className="g-card" role="alert">
          <Text variant="title-3" as="h2">{phase.title}</Text>
          <Text as="p" color="text-2" className="g-gap-xs">{phase.body}</Text>
          {phase.home ? <div className="g-gap-md"><a className="tn-btn" href="/">See what&apos;s on in Nairobi</a></div> : null}
          {phase.canRetry ? (
            <div className="g-gap-md"><Button variant="secondary" onClick={() => { setPhase({ kind: "joining" }); void join(); }}>Try again</Button></div>
          ) : null}
        </section>
      ) : closed && !showSignIn ? (
        <section className="g-card">
          <Text variant="title-3" as="h2">
            {preview && ["locked", "booking", "booked"].includes(preview.status) ? "This plan is decided" : "This plan is full"}
          </Text>
          <Text as="p" color="text-2" className="g-gap-xs">New people can&apos;t join now. Already in it? Sign in to see the plan.</Text>
          <div className="g-gap-md"><Button variant="secondary" onClick={() => setShowSignIn(true)}>I&apos;m already in this plan</Button></div>
        </section>
      ) : (
        <>
          {preview?.approvalNeeded ? (
            <Notice tone="dusk" icon="users">{organiser} lets each person in, so you may wait a moment after the code.</Notice>
          ) : null}
          <SignIn
            title={preview ? "First, who are you?" : "Sign in to see your plan"}
            intro={preview ? "So the crew knows you're in. One code by SMS and you're voting." : "Use the number you joined with."}
            submitLabel="Send code"
            onSignedIn={onSignedIn}
            onWarm={() => void loadHome().catch(() => undefined)}
          />
        </>
      )}
    </Shell>
  );
}

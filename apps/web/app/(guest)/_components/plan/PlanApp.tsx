"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button, Notice, Text } from "@tonightly/ui-web";
import type { PlanPreview } from "../../_lib/server";
import dynamic from "next/dynamic";
import { clearSession, readSession } from "../../_lib/store";
import { errorCode, errorText } from "../../_lib/errors";
import { formatWhen, people, planTitle } from "../../_lib/format";
import { Hero, Shell } from "../Shell";
import { REMINDERS_CONSENT, SignIn, type SignInResult } from "../SignIn";
import { LinkGone } from "../LinkGone";

const loadHome = () => import("./PlanHome");
/** W3 loads after the first screen: the guest is typing their name meanwhile. */
const PlanHome = dynamic(() => loadHome().then((m) => m.PlanHome), {
  loading: () => (
    <section className="g-card g-center" aria-live="polite">
      <span className="tn-spinner tn-spinner-primary" aria-hidden />
    </section>
  ),
});
const call: typeof import("../../_lib/api").call = async (name, req) => (await import("../../_lib/api")).call(name, req);

type Phase =
  | { kind: "signin" }
  | { kind: "joining" }
  | { kind: "waiting" }
  | { kind: "home"; planId: string }
  | { kind: "blocked"; title: string; body: string; canRetry?: boolean }
  /** No preview and not a member: the link has ended for this person. */
  | { kind: "gone" };

const WAIT_POLL_MS = 15_000;

/** W1 to W3: the share link, sign-in, the approval wait, then the light plan home. */
export function PlanApp({ code, preview, gone }: { code: string; preview: PlanPreview | null; gone?: "expired" | "unavailable" }) {
  const [phase, setPhase] = useState<Phase>({ kind: "signin" });
  const [showSignIn, setShowSignIn] = useState(preview?.joinable ?? false);
  const busy = useRef(false);

  const organiser = preview?.organiserFirstName ?? "the organiser";

  const join = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const r = await call("joinPlan", { body: { linkCode: code } });
      setPhase(r.joinApproved ? { kind: "home", planId: r.planId } : { kind: "waiting" });
    } catch (e) {
      const c = errorCode(e);
      if (c === "unauthorised" || c === "session_ended") {
        clearSession();
        setPhase({ kind: "signin" });
      } else if (c === "plan_closed") {
        setPhase({ kind: "blocked", title: "This plan is already decided", body: `Ask ${organiser} to add you, or start your own plan in the app.` });
      } else if (!preview && (c === "not_found" || c === "forbidden")) {
        setPhase({ kind: "gone" });
      } else if (c === "plan_full") {
        setPhase({ kind: "blocked", title: "This plan is full", body: `${errorText(e)} Ask ${organiser} if there's room.` });
      } else if (c === "not_found") {
        setPhase({ kind: "blocked", title: "This link has expired", body: "Links stop working when the plan ends. Ask for a new one." });
      } else if (c === "forbidden") {
        setPhase({ kind: "blocked", title: "You can't join with this link", body: errorText(e) });
      } else {
        setPhase({ kind: "blocked", title: "We couldn't open the plan", body: errorText(e), canRetry: true });
      }
    } finally {
      busy.current = false;
    }
  }, [code, organiser, preview]);

  // A guest who opened the link before is still signed in: go straight in.
  useEffect(() => {
    if (readSession()) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the session lives in browser storage, outside React; the server render cannot know it
      setPhase({ kind: "joining" });
      void join();
    }
  }, [join]);

  // Waiting for the organiser: asking again is safe (joining twice returns the same membership).
  useEffect(() => {
    if (phase.kind !== "waiting") return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void join();
    }, WAIT_POLL_MS);
    return () => clearInterval(t);
  }, [phase.kind, join]);

  async function onSignedIn(r: SignInResult) {
    if (r.remindersConsent) {
      // Asked for on the form, unticked by default. A failure here must not stop the join.
      void call("recordConsent", { body: REMINDERS_CONSENT }).catch(() => undefined);
    }
    setPhase({ kind: "joining" });
    await join();
  }

  if (phase.kind === "home") return <PlanHome planId={phase.planId} onSignedOut={() => setPhase({ kind: "signin" })} />;

  // No preview: the link is closed to newcomers. Members signed in here were let through above.
  if (!preview && (phase.kind === "gone" || (phase.kind === "signin" && !showSignIn)))
    return <LinkGone reason={gone ?? "expired"} onMember={() => { setPhase({ kind: "signin" }); setShowSignIn(true); }} />;

  const closed = !preview?.joinable;

  return (
    <Shell>
      {preview ? (
        <Hero
          overline={`${preview.organiserFirstName ?? "Someone"} invited you to`}
          organiser={preview.organiserFirstName ?? "Someone"}
          title={planTitle(preview.title, preview.occasion)}
          when={formatWhen(preview.planDate, preview.proposedWindow)}
          count={people(preview.memberCount)}
        />
      ) : null}

      {phase.kind === "joining" ? (
        <section className="g-card g-center" aria-live="polite">
          <span className="tn-spinner tn-spinner-primary" aria-hidden />
          <Text variant="label" as="p">Opening the plan…</Text>
        </section>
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
            intro={preview ? "So the crew knows your vote, and we can text you the plan. Your number is only used for this plan." : "Use the number you joined with."}
            submitLabel="Send code"
            onSignedIn={onSignedIn}
            onWarm={() => void loadHome().catch(() => undefined)}
          />
        </>
      )}
    </Shell>
  );
}

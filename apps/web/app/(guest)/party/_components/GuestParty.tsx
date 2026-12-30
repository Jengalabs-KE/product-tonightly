"use client";

import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import { Badge, Button, Chip, ChipRow, Icon, Text, TextField } from "@tonightly/ui-web";
import { clearSession, readSession } from "../../_lib/store";
import { errorText } from "../../_lib/errors";
import { formatDeadline, formatWhen, people } from "../../_lib/format";
import { icsFile } from "../../_lib/ics";
import { partyTypeLabel, rsvpProblem } from "../../_lib/party";
import { LinkGone } from "../../_components/LinkGone";
import { Hero, Shell } from "../../_components/Shell";
import { RsvpCardSkeleton } from "../../_components/Skeleton";
import { reminderAnswer, remindersConsent, SignIn, type SignInResult } from "../../_components/SignIn";
import { useLinkTerms } from "../../_components/useLinkTerms";
import type { PartyPreview } from "../_lib/server";
import { keepAnswers, stageOf, type PartyView, type RsvpAnswer, type RsvpInput } from "../_lib/guest";
import { usePartyWatch, type MainSignIn } from "../_lib/party-watch";

type Look = ComponentType<{ planId: string; onAnswer: (host: MainSignIn | null) => void }>;
const HostLook = lazy<Look>(() => import("./HostLook").catch(() => ({ default: NoHostLook })));

const ANSWERS: Array<{ v: RsvpAnswer; label: string; icon: "heart" | "hand-palm" | "x" }> = [
  { v: "going", label: "Going", icon: "heart" },
  { v: "maybe", label: "Maybe", icon: "hand-palm" },
  { v: "cant", label: "Can't go", icon: "x" },
];

/** What a guest has typed and not sent. Kept here and not in the form, so nothing the server says loses it. */
type Draft = { answer: RsvpAnswer | null; answers: Record<string, string>; plusOnes: number };

/** The main sign-in of Plansy is in this browser (src/consumer/session/SessionProvider.tsx). */
function hasMainSignIn(): boolean {
  try {
    return !!localStorage.getItem("tn.session.v1");
  } catch {
    return false;
  }
}

/** The host check could not load: go on as if this is not the host. */
function NoHostLook({ onAnswer }: { onAnswer: (host: MainSignIn | null) => void }) {
  useEffect(() => onAnswer(null), [onAnswer]);
  return null;
}

/** Party invite (screen 39) on B31's routes: details, RSVP with answers, the address only while the server gives it, the 18+ label. */
export function GuestParty({ code, preview }: { code: string; preview: PartyPreview }) {
  const planId = preview.planId;
  const { phase, sure, party: latest, start, send, tryAgain, leave } = usePartyWatch(planId, code);
  const [member, setMember] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<(Draft & { who: string }) | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [look, setLook] = useState<"no" | "asking" | "host">("no");
  /** The host check is under way, and nobody has signed in here since it began. */
  const looking = useRef(false);
  const terms = useLinkTerms(<RsvpCardSkeleton label="Opening the invite…" />);
  const party = latest ?? preview;
  const host = party.hostFirstName ?? "The host";
  /** The same, for the middle of a sentence. */
  const theHost = party.hostFirstName ?? "the host";

  useEffect(() => {
    if (!terms.ready) return;
    if (readSession()) void start();
    else if (hasMainSignIn()) {
      looking.current = true;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the session lives in browser storage, outside React
      setLook("asking");
    }
  }, [terms.ready, start]);

  const onLook = useCallback((as: MainSignIn | null) => {
    if (!looking.current) return;
    looking.current = false;
    setLook(as ? "host" : "no");
    if (as) void start(as);
  }, [start]);

  /** A shared phone should not keep showing the address, nor what was typed. */
  async function signOut() {
    setSigningOut(true);
    leave();
    closeForm();
    await import("../../_lib/api").then(({ call }) => call("signOut")).catch(() => undefined);
    clearSession();
    setSigningOut(false);
  }

  async function onSignedIn(r: SignInResult) {
    const { call } = await import("../../_lib/api");
    const answer = reminderAnswer(r);
    if (answer !== null) void call("recordConsent", { body: remindersConsent(answer) }).catch(() => undefined);
    looking.current = false;
    setLook("no");
    await start();
  }

  function closeForm() {
    setDraft(null);
    setEditing(false);
  }

  const view = phase.kind === "ready" ? phase.view : null;
  const stage = view ? stageOf(view) : null;
  const isHost = view?.role === "host";
  const mine = phase.kind === "ready" && draft?.who === phase.who ? draft : null;
  const calledOff = party.status === "cancelled";
  const over = party.status === "over";
  const form = stage === "answer" || (!!view?.rsvp && !view.rsvp.declined && (editing || !!mine) && party.rsvpOpen);
  /** Somebody new can answer here. Without a link, or with one that is off, closed or full, nobody can. */
  const canJoin = party.joinable && !!code;
  const canAnswer = party.rsvpOpen && (view ? isHost || stage === "answer" || (!!view.rsvp && !view.rsvp.declined) : canJoin);
  /** Only the first look at the link says that the party is full: later, "not joinable" may also be a link that is off. */
  const fullOrClosed = !party.rsvpOpen || !latest;
  /** Who gets the address. Still waiting though no approval is asked any more: the host lets them in, or a new answer does. */
  const letsIn = party.approvalNeeded ? "host" : stage === "waiting" ? "list" : "answer";
  const showArea = !calledOff && !over && !whereOf(view) && stage !== "cant" && stage !== "declined";
  const lookup = look === "no" ? null : <Suspense fallback={null}><HostLook planId={planId} onAnswer={onLook} /></Suspense>;

  // The server has no party here for this person. The same page as any ended link, so it gives no hint why.
  if (phase.kind === "gone") return <>{lookup}<LinkGone reason="expired" what="party" /></>;

  return (
    <>
    {lookup}
    <Shell>
      <Hero
        overline={isHost ? "Your party" : `${host} invited you to`}
        organiser={host}
        title={party.title}
        when={formatWhen(party.planDate, party.window)}
        count={party.goingCount && !calledOff && !over ? `${people(party.goingCount)} going` : undefined}
        closes={party.rsvpDeadline && canAnswer ? `RSVP by ${formatDeadline(party.rsvpDeadline)}` : null}
      >
        <div className="g-row g-hero-badges">
          <Badge tone="glass" icon="sparkle" iconWeight="fill">{partyTypeLabel(party.type)}</Badge>
          {party.adultsOnly ? <Badge tone="glow">18+, bring ID</Badge> : null}
          {party.plusOnesAllowed && canAnswer ? <Badge tone="glass">{party.plusOnesAllowed === 1 ? "Plus-one welcome" : `Bring up to ${party.plusOnesAllowed}`}</Badge> : null}
        </div>
      </Hero>

      {showArea ? (
        <section className="g-card g-address" aria-label="Where">
          <Icon name="map-pin" size={22} />
          <div>
            <Text variant="label" as="p">{party.areaName ?? "Location"}</Text>
            <Text variant="caption" color="muted" as="p">
              {stage === "in" && sure === "yes" ? `${host} hasn't added the address yet. It shows here when they do.` : onlyFor(letsIn, isHost ? null : theHost)}
            </Text>
          </div>
        </section>
      ) : null}

      {terms.card ?? (calledOff ? (
        <section className="g-card" role="status" data-testid="party-called-off">
          <Text variant="title-3" as="h2">{isHost ? "This party is called off" : `${host} called this party off`}</Text>
          <Text as="p" color="text-2" className="g-gap-xs">{isHost ? "New guests can't open it any more." : `It isn't happening, so please don't travel. Questions? Ask ${theHost}.`}</Text>
        </section>
      ) : phase.kind === "signin" && !signingOut ? (
        !canJoin && !member ? (
          <section className="g-card"><Text variant="title-3" as="h2">{over ? "This party is over" : !party.rsvpOpen ? "RSVPs are closed" : code && fullOrClosed ? "This party is full" : "Already answered?"}</Text>
            <Text as="p" color="text-2" className="g-gap-xs">{over || !code || !fullOrClosed ? "" : `Ask ${theHost} if there's still room. Already answered? `}Sign in to see your RSVP, and the address if you&apos;re on the list and there is one.</Text>
            <div className="g-gap-md"><Button variant="secondary" onClick={() => setMember(true)}>I already RSVP&apos;d</Button></div></section>
        ) : (
          <SignIn
            title={canJoin ? "RSVP with your number" : "Already answered?"}
            intro={canJoin ? `So ${theHost} knows who's coming. ${onlyFor(letsIn, theHost)}` : "Sign in with the number you RSVP'd with to see your RSVP."}
            submitLabel="Send code"
            onSignedIn={onSignedIn}
            onWarm={() => void import("../../_lib/api").catch(() => undefined)}
          />
        )
      ) : phase.kind === "signin" || phase.kind === "loading" ? (
        <RsvpCardSkeleton label={signingOut ? "Signing out…" : "Opening the invite…"} />
      ) : phase.kind === "error" ? (
        <section className="g-card" role="alert">
          <Text variant="title-3" as="h2">We couldn&apos;t open the invite</Text>
          <Text as="p" color="text-2" className="g-gap-xs">{phase.text}</Text>
          <div className="g-gap-md"><Button variant="secondary" onClick={tryAgain}>Try again</Button></div>
        </section>
      ) : form ? (
        <RsvpForm view={view!} draft={mine} onDraft={(d) => setDraft({ ...d, who: phase.who })}
          onSend={async (input) => { await send(input); closeForm(); }}
          onCancel={view!.rsvp ? closeForm : undefined} />
      ) : sure === "checking" ? (
        <RsvpCardSkeleton label="Checking the invite…" />
      ) : sure !== "yes" ? (
        <section className="g-card" role="status" data-testid="party-unsure">
          <Text variant="title-3" as="h2">We can&apos;t check this right now</Text>
          <Text as="p" color="text-2" className="g-gap-xs">This page fills in again as soon as we can{isHost ? "" : ", with the address if you're on the list and there is one"}.{over ? "" : " The day and time above may have changed too."}</Text>
          <div className="g-gap-md"><Button variant="secondary" loading={sure === "retrying"} onClick={tryAgain}>Try again</Button></div>
        </section>
      ) : isHost ? (
        <section className="g-card" role="status">
          <Text variant="overline" color="primary" as="p">You&apos;re the host</Text>
          <Text variant="title-3" as="h2">{over ? "This party is over" : `${view!.host ? view!.host.counts.going + view!.host.counts.plusOnes : party.goingCount} going${view!.host?.counts.waiting ? `, ${view!.host.counts.waiting} waiting for you` : ""}`}</Text>
          <Text as="p" color="text-2" className="g-gap-xs">{hostNote(view!)}</Text>
        </section>
      ) : stage === "closed-no-answer" ? (
        <section className="g-card" role="status">
          <Text variant="title-3" as="h2">{over ? "This party is over" : party.rsvpOpen ? "This party is full" : "RSVPs are closed"}</Text>
          <Text as="p" color="text-2" className="g-gap-xs">We can&apos;t find an RSVP from you for this party.{over ? "" : ` Ask ${theHost} if there's still room.`}</Text>
        </section>
      ) : stage === "declined" ? (
        <section className="g-card" role="status">
          <Text variant="title-3" as="h2">Not this time</Text>
          <Text as="p" color="text-2" className="g-gap-xs">{host} couldn&apos;t fit you in for this one.</Text>
        </section>
      ) : (
        <RsvpStatus view={view!} host={host} onChange={() => setEditing(true)} />
      ))}
      {phase.kind === "ready" ? (
        <footer className="g-foot">
          {look === "host" ? null : (
            <Text variant="caption" color="muted" as="p">
              Signed in as {readSession()?.firstName ?? "a guest"}.{" "}
              <Button variant="ghost" size="xs" onClick={() => void signOut()}>Sign out</Button>
            </Text>
          )}
          <Text variant="caption" color="muted" as="p"><a href="/party/new" data-testid="host-your-own">Host your own party</a></Text>
        </footer>
      ) : null}
    </Shell>
    </>
  );
}

/** Who gets the address. True whether or not there is one yet. `host` null: said to the host. */
function onlyFor(letsIn: "host" | "list" | "answer", host: string | null): string {
  if (letsIn === "list") return "The address is only for guests on the list.";
  return `The address is only for guests ${letsIn === "host" ? `${host ?? "you"} let${host ? "s" : ""} in` : "who answer Going or Maybe"}.`;
}

/** What the host's own link does now. */
function hostNote({ party, host }: PartyView): string {
  if (party.status === "over") return "Guests can't answer any more.";
  const off = host?.linkOn === false;
  const says = [off && "Your link is off. New guests can't open it.", !party.rsvpOpen && "RSVPs are closed."].filter(Boolean);
  if (says.length) return says.join(" ");
  return party.joinable ? "Guests answer on this page, from the link you share." : "This party is full. New guests can't answer on this page.";
}

/** The address, or the listed place, while the server gives it. */
function whereOf(view: PartyView | null): string | null {
  if (!view || view.role === "host") return null;
  return view.address ?? (view.venue ? `${view.venue.name}${view.venue.areaName ? `, ${view.venue.areaName}` : ""}` : null);
}

function RsvpForm({ view, draft, onDraft, onSend, onCancel }: { view: PartyView; draft: Draft | null; onDraft: (d: Draft) => void; onSend: (input: RsvpInput) => Promise<void>; onCancel?: () => void }) {
  const p = view.party;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const now: Draft = draft ?? { answer: view.rsvp?.answer ?? null, answers: view.rsvp?.answers ?? {}, plusOnes: view.rsvp?.plusOnes ?? 0 };
  const { answer, answers } = now;
  // The host may allow fewer while the form is open.
  const plusOnes = Math.min(now.plusOnes, p.plusOnesAllowed);
  const change = (d: Partial<Draft>) => onDraft({ ...now, ...d });

  async function submit() {
    if (!answer) return setError("Pick Going, Maybe or Can't go.");
    const body = {
      answer,
      answers: keepAnswers(p.questions, answers),
      plusOnes: answer === "cant" ? 0 : plusOnes,
    };
    const problem = rsvpProblem(p, body);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    try {
      await onSend(body);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="g-card g-arrive" aria-labelledby="g-rsvp-title">
      <Text variant="title-3" as="h2" id="g-rsvp-title">Are you coming?</Text>
      <ChipRow label="Your answer">
        {ANSWERS.map((a) => (
          <Chip key={a.v} icon={a.icon} selected={answer === a.v} onClick={() => { change({ answer: a.v }); setError(null); }}>{a.label}</Chip>
        ))}
      </ChipRow>
      {answer && answer !== "cant" ? (
        <div className="g-answers">
          {p.plusOnesAllowed > 0 ? (
            <div>
              <Text variant="label" as="h3">Bringing anyone?</Text>
              <ChipRow label="Bringing anyone?">
                {Array.from({ length: p.plusOnesAllowed + 1 }, (_, n) => (
                  <Chip key={n} selected={plusOnes === n} onClick={() => { change({ plusOnes: n }); setError(null); }}>{n === 0 ? "Just me" : `Me + ${n}`}</Chip>
                ))}
              </ChipRow>
            </div>
          ) : null}
          {p.questions.map((q) => (
            <TextField key={q} label={q} outline maxLength={300} value={answers[q] ?? ""} hint="Only the host sees this."
              onChange={(e) => change({ answers: { ...answers, [q]: e.target.value } })} />
          ))}
          {p.adultsOnly ? <Text variant="caption" color="muted" as="p">This party is 18+, bring ID. The host may check at the door.</Text> : null}
        </div>
      ) : null}
      {error ? <p className="g-error" role="alert">{error}</p> : null}
      <div className="g-row g-gap-md">
        <Button loading={busy} disabled={!answer} onClick={() => void submit()}>Send RSVP</Button>
        {onCancel ? <Button variant="ghost" onClick={onCancel}>Cancel</Button> : null}
      </div>
    </section>
  );
}

function downloadIcs(view: PartyView) {
  const w = view.party.window;
  const text = icsFile({ uid: view.party.planId, title: view.party.title, start: w.start, end: w.end, location: view.address, description: "Invite on Plansy." });
  const url = URL.createObjectURL(new Blob([text], { type: "text/calendar" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "plansy-party.ics";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function RsvpStatus({ view, host, onChange }: { view: PartyView; host: string; onChange: () => void }) {
  const r = view.rsvp!;
  const label = ANSWERS.find((a) => a.v === r.answer)!.label;
  const over = view.party.status === "over";
  const where = whereOf(view);
  return (
    <>
      <section className="g-card g-arrive" aria-live="polite">
        <Text variant="overline" color="primary" as="p">Your RSVP</Text>
        <Text variant="title-2" as="h2">{r.answer === "cant" ? "You can't make it" : over ? "This party is over" : `${label}${r.plusOnes ? ` + ${r.plusOnes}` : ""}`}</Text>
        <Text as="p" color="text-2" className="g-gap-xs">
          {r.answer === "cant"
            ? `Thanks for letting ${view.party.hostFirstName ?? "the host"} know.`
            : r.accepted
              ? `${host} ${over ? "had" : "has"} you on the list.`
              : over
                ? "There's nothing more to do here."
                : `${host} hasn't let you in yet. You'll see it here when they do. You can close this page and open the link again later.`}
        </Text>
        {view.party.rsvpOpen ? (
          <div className="g-gap-md"><Button size="sm" variant="secondary" onClick={onChange}>Change my answer</Button></div>
        ) : null}
      </section>
      {where ? (
        <section className="g-card g-address" aria-labelledby="g-addr-title" aria-live="polite">
          <Icon name="map-pin" size={22} weight="fill" className="tn-c-primary" />
          <div>
            <Text variant="label" as="h2" id="g-addr-title">The address</Text>
            <Text variant="body-lg" as="p">{where}</Text>
            <Text variant="caption" color="muted" as="p" className="g-gap-xs">Only for guests on the list. Please don&apos;t share it.</Text>
            {over ? null : (
              <div className="g-gap-sm">
                <Button size="sm" variant="secondary" onClick={() => downloadIcs(view)}>Add to calendar</Button>
                <Text variant="caption" color="muted" as="p" className="g-gap-xs">Your calendar won&apos;t change if the party does. This page will.</Text>
              </div>
            )}
          </div>
        </section>
      ) : null}
      {view.whoIsGoing?.length ? (
        <section className="g-card" aria-label={over ? "Who was going" : "Who's going"}>
          <Text variant="label" as="h2">{over ? "Who was going" : "Who's going"}</Text>
          <Text as="p" color="text-2" className="g-gap-xs">{view.whoIsGoing.join(", ")}</Text>
        </section>
      ) : null}
    </>
  );
}

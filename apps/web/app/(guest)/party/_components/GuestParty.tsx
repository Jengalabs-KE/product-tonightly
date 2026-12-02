"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Badge, Button, Chip, ChipRow, Icon, Text, TextField } from "@tonightly/ui-web";
import { clearSession, readSession } from "../../_lib/store";
import { errorText, isApiError } from "../../_lib/errors";
import { formatDeadline, formatWhen, people } from "../../_lib/format";
import { icsFile } from "../../_lib/ics";
import { partyTypeLabel, rsvpProblem } from "../../_lib/party";
import { Hero, Shell } from "../../_components/Shell";
import { reminderAnswer, remindersConsent, SignIn, type SignInResult } from "../../_components/SignIn";
import type { PartyPreview } from "../_lib/server";
import { keepAnswers, partyCalls, stageOf, type GuestCall, type PartyView, type RsvpAnswer } from "../_lib/guest";

const ANSWERS: Array<{ v: RsvpAnswer; label: string; icon: "heart" | "hand-palm" | "x" }> = [
  { v: "going", label: "Going", icon: "heart" },
  { v: "maybe", label: "Maybe", icon: "hand-palm" },
  { v: "cant", label: "Can't go", icon: "x" },
];
const POLL_MS = 10_000;

type Phase = { kind: "signin" } | { kind: "loading" } | { kind: "ready"; view: PartyView; editing: boolean } | { kind: "error"; text: string };

/** The party calls for this link only, through the signed-in guest client (loaded after the first screen). */
async function calls(planId: string, code: string) {
  const { call } = await import("../../_lib/api");
  return partyCalls(call as GuestCall, { planId, code });
}

/** Party invite (screen 39) on B31's routes: details, RSVP with answers, the address only after the host accepts, 18+ check. */
export function GuestParty({ code, preview }: { code: string; preview: PartyPreview }) {
  const [phase, setPhase] = useState<Phase>({ kind: "signin" });
  const [member, setMember] = useState(false);
  const busy = useRef(false);
  /** Bumped on every RSVP save: a poll that started before it is older than the screen. */
  const writeSeq = useRef(0);
  const host = preview.hostFirstName ?? "The host";
  const planId = preview.planId;

  const load = useCallback(async (quiet = false) => {
    if (busy.current) return;
    busy.current = true;
    try {
      const seq = writeSeq.current;
      const view = await (await calls(planId, code)).view();
      if (seq !== writeSeq.current) return;
      setPhase((p) => ({ kind: "ready", view, editing: p.kind === "ready" ? p.editing : !view.rsvp }));
    } catch (e) {
      if (isApiError(e) && (e.status === 401 || e.code === "unauthorised" || e.code === "session_ended")) {
        clearSession();
        setPhase({ kind: "signin" });
      } else if (!quiet) setPhase({ kind: "error", text: errorText(e) });
    } finally {
      busy.current = false;
    }
  }, [planId, code]);

  useEffect(() => {
    if (!readSession()) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the session lives in browser storage, outside React
    setPhase({ kind: "loading" });
    void load();
  }, [load]);

  // Waiting for the host to accept: check now and then while the page is in view.
  const waiting = phase.kind === "ready" && stageOf(phase.view) === "waiting";
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => document.visibilityState === "visible" && void load(true), POLL_MS);
    return () => clearInterval(t);
  }, [waiting, load]);

  /** A shared phone should not keep showing the address. */
  async function signOut() {
    const { call } = await import("../../_lib/api");
    await call("signOut").catch(() => undefined);
    clearSession();
    setPhase({ kind: "signin" });
  }

  async function onSignedIn(r: SignInResult) {
    const { call } = await import("../../_lib/api");
    const answer = reminderAnswer(r);
    if (answer !== null) void call("recordConsent", { body: remindersConsent(answer) }).catch(() => undefined);
    setPhase({ kind: "loading" });
    await load();
  }

  const view = phase.kind === "ready" ? phase.view : null;
  const stage = view ? stageOf(view) : null;
  const calledOff = preview.status === "cancelled" || stage === "called-off";
  const showArea = !calledOff && !(view?.address) && stage !== "cant" && stage !== "declined";

  return (
    <Shell>
      <Hero
        overline={`${host} invited you to`}
        organiser={host}
        title={preview.title}
        when={formatWhen(preview.planDate, preview.window)}
        count={preview.goingCount ? `${people(preview.goingCount)} going` : undefined}
        closes={preview.rsvpDeadline ? `RSVP by ${formatDeadline(preview.rsvpDeadline)}` : null}
      >
        <div className="g-row g-hero-badges">
          <Badge tone="glass" icon="sparkle" iconWeight="fill">{partyTypeLabel(preview.type)}</Badge>
          {preview.adultsOnly ? <Badge tone="glow">18+</Badge> : null}
          {preview.plusOnesAllowed ? <Badge tone="glass">Plus-one welcome</Badge> : null}
        </div>
      </Hero>

      {showArea ? (
        <section className="g-card g-address" aria-label="Where">
          <Icon name="map-pin" size={22} />
          <div>
            <Text variant="label" as="p">{preview.areaName ?? "Location"}</Text>
            <Text variant="caption" color="muted" as="p">The street address shows here once {host} accepts you.</Text>
          </div>
        </section>
      ) : null}

      {calledOff ? (
        <section className="g-card" role="status" data-testid="party-called-off">
          <Text variant="title-3" as="h2">{host} called this party off</Text>
          <Text as="p" color="text-2" className="g-gap-xs">Nothing to do here. If you had plans to go, the host may message you.</Text>
        </section>
      ) : phase.kind === "signin" ? (
        !preview.joinable && !member ? (
          <section className="g-card"><Text variant="title-3" as="h2">{preview.status === "over" ? "This party is over" : preview.rsvpOpen ? "This party is full" : "RSVPs are closed"}</Text>
            <Text as="p" color="text-2" className="g-gap-xs">Ask {host} if there&apos;s still room. Already answered? Sign in to see your RSVP and the address.</Text>
            <div className="g-gap-md"><Button variant="secondary" onClick={() => setMember(true)}>I already RSVP&apos;d</Button></div></section>
        ) : (
          <SignIn
            title="RSVP with your number"
            intro={`So ${host} knows who's coming, and you can see the address once you're on the list.`}
            submitLabel="Send code"
            onSignedIn={onSignedIn}
            onWarm={() => void import("../../_lib/api").catch(() => undefined)}
          />
        )
      ) : phase.kind === "loading" ? (
        <section className="g-card g-center" aria-live="polite"><span className="tn-spinner tn-spinner-primary" aria-hidden /><Text variant="label" as="p">Opening the invite…</Text></section>
      ) : phase.kind === "error" ? (
        <section className="g-card" role="alert">
          <Text variant="title-3" as="h2">We couldn&apos;t open the invite</Text>
          <Text as="p" color="text-2" className="g-gap-xs">{phase.text}</Text>
          <div className="g-gap-md"><Button variant="secondary" onClick={() => { setPhase({ kind: "loading" }); void load(); }}>Try again</Button></div>
        </section>
      ) : stage === "host" ? (
        <section className="g-card" role="status">
          <Text variant="overline" color="primary" as="p">You&apos;re the host</Text>
          <Text variant="title-3" as="h2">{`${view!.host ? view!.host.counts.going + view!.host.counts.plusOnes : preview.goingCount} going`}{view!.host?.counts.waiting ? `, ${view!.host.counts.waiting} waiting for you` : ""}</Text>
          <Text as="p" color="text-2" className="g-gap-xs">This is the page your guests see. Let guests in and message them from Plansy.</Text>
        </section>
      ) : stage === "closed-no-answer" ? (
        <section className="g-card" role="status">
          <Text variant="title-3" as="h2">{view!.party.rsvpOpen ? "This party is full" : "RSVPs are closed"}</Text>
          <Text as="p" color="text-2" className="g-gap-xs">We can&apos;t find an RSVP from you for this party. Ask {host} if there&apos;s still room.</Text>
        </section>
      ) : stage === "declined" ? (
        <section className="g-card" role="status">
          <Text variant="title-3" as="h2">Not this time</Text>
          <Text as="p" color="text-2" className="g-gap-xs">{host} couldn&apos;t fit you in for this one.</Text>
        </section>
      ) : (phase.editing && view!.party.rsvpOpen) || !view!.rsvp ? (
        <RsvpForm planId={planId} code={code} view={view!} onSaved={(v) => { writeSeq.current++; setPhase({ kind: "ready", view: v, editing: false }); }}
          onCancel={view!.rsvp ? () => setPhase({ kind: "ready", view: view!, editing: false }) : undefined} />
      ) : (
        <RsvpStatus view={view!} host={host} onChange={() => setPhase({ kind: "ready", view: view!, editing: true })} />
      )}
      {phase.kind === "ready" ? (
        <footer className="g-foot">
          <Text variant="caption" color="muted" as="p">
            Signed in as {readSession()?.firstName ?? "a guest"}.{" "}
            <Button variant="ghost" size="xs" onClick={() => void signOut()}>Sign out</Button>
          </Text>
          <Text variant="caption" color="muted" as="p"><a href="/party/new" data-testid="host-your-own">Host your own party</a></Text>
        </footer>
      ) : null}
    </Shell>
  );
}

function RsvpForm({ planId, code, view, onSaved, onCancel }: { planId: string; code: string; view: PartyView; onSaved: (v: PartyView) => void; onCancel?: () => void }) {
  const p = view.party;
  const [answer, setAnswer] = useState<RsvpAnswer | null>(view.rsvp?.answer ?? null);
  const [answers, setAnswers] = useState<Record<string, string>>(view.rsvp?.answers ?? {});
  const [plusOnes, setPlusOnes] = useState(view.rsvp?.plusOnes ?? 0);
  // An earlier going or maybe answer to this 18+ party already confirmed the age.
  const [adult, setAdult] = useState(!!view.rsvp && view.rsvp.answer !== "cant" && p.adultsOnly);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!answer) return setError("Pick Going, Maybe or Can't go.");
    const body = {
      answer,
      answers: keepAnswers(p.questions, answers),
      plusOnes: answer === "cant" ? 0 : plusOnes,
      confirmed18Plus: adult,
    };
    const problem = rsvpProblem(p, body);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    try {
      if (p.adultsOnly && answer !== "cant") {
        // The 18+ answer is kept on the account (docs/product/09, J10); the host checks at the door.
        const { call } = await import("../../_lib/api");
        await call("updateMe", { body: { declared18Plus: true } });
      }
      onSaved(await (await calls(planId, code)).rsvp(body));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="g-card" aria-labelledby="g-rsvp-title">
      <Text variant="title-3" as="h2" id="g-rsvp-title">Are you coming?</Text>
      <ChipRow label="Your answer">
        {ANSWERS.map((a) => (
          <Chip key={a.v} icon={a.icon} selected={answer === a.v} onClick={() => { setAnswer(a.v); setError(null); }}>{a.label}</Chip>
        ))}
      </ChipRow>
      {answer && answer !== "cant" ? (
        <div className="g-answers">
          {p.plusOnesAllowed > 0 ? (
            <div>
              <Text variant="label" as="h3">Bringing anyone?</Text>
              <ChipRow label="Bringing anyone?">
                {Array.from({ length: p.plusOnesAllowed + 1 }, (_, n) => (
                  <Chip key={n} selected={plusOnes === n} onClick={() => { setPlusOnes(n); setError(null); }}>{n === 0 ? "Just me" : `Me + ${n}`}</Chip>
                ))}
              </ChipRow>
            </div>
          ) : null}
          {p.questions.map((q) => (
            <TextField key={q} label={q} outline maxLength={300} value={answers[q] ?? ""} hint="Only the host sees this."
              onChange={(e) => setAnswers((a) => ({ ...a, [q]: e.target.value }))} />
          ))}
          {p.adultsOnly ? (
            <label className="g-check">
              <input type="checkbox" checked={adult} onChange={(e) => { setAdult(e.target.checked); setError(null); }} />
              <span>
                <span className="tn-t-label">I&apos;m 18 or over</span>
                <span className="tn-t-caption tn-c-muted g-block">This party is 18+. The host may ask for ID at the door.</span>
              </span>
            </label>
          ) : null}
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
  const where = view.address ?? (view.venue ? `${view.venue.name}${view.venue.areaName ? `, ${view.venue.areaName}` : ""}` : null);
  return (
    <>
      <section className="g-card" aria-live="polite">
        <Text variant="overline" color="primary" as="p">Your RSVP</Text>
        <Text variant="title-2" as="h2">{r.answer === "cant" ? "You can't make it" : `${label}${r.plusOnes ? ` + ${r.plusOnes}` : ""}`}</Text>
        <Text as="p" color="text-2" className="g-gap-xs">
          {r.answer === "cant"
            ? `Thanks for letting ${host} know.`
            : r.accepted
              ? `${host} has you on the list.`
              : `${host} lets each guest in. The address shows here as soon as they do. You can close this page and open the link again later.`}
        </Text>
        {view.party.rsvpOpen ? (
          <div className="g-gap-md"><Button size="sm" variant="secondary" onClick={onChange}>Change my answer</Button></div>
        ) : null}
      </section>
      {where ? (
        <section className="g-card g-address" aria-labelledby="g-addr-title">
          <Icon name="map-pin" size={22} weight="fill" className="tn-c-primary" />
          <div>
            <Text variant="label" as="h2" id="g-addr-title">The address</Text>
            <Text variant="body-lg" as="p">{where}</Text>
            <Text variant="caption" color="muted" as="p" className="g-gap-xs">Only for guests {host} has accepted. Please don&apos;t share it.</Text>
            <div className="g-gap-sm">
              <Button size="sm" variant="secondary" onClick={() => downloadIcs(view)}>Add to calendar</Button>
            </div>
          </div>
        </section>
      ) : null}
      {view.whoIsGoing?.length ? (
        <section className="g-card" aria-label="Who's going">
          <Text variant="label" as="h2">Who&apos;s going</Text>
          <Text as="p" color="text-2" className="g-gap-xs">{view.whoIsGoing.join(", ")}</Text>
        </section>
      ) : null}
    </>
  );
}

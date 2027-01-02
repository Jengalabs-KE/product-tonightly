"use client";

import { MADE_UP_VENUE, VOTE_TOTALS_NOTE, eventOffHeadline, eventStatusWord, isMadeUpVenueName, placeShutHeadline, placeShutNotice } from "@tonightly/contracts";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { choiceKey, markedOptions, overtaken, savedOn, savingAnswer, writeQueue, type Choice } from "../../_lib/guest/choices";
import { GuestCallError, guestClient } from "../../_lib/guest/client";
import { DEFAULT_GUEST_NAME, isDecidedStatus, isEndedStatus, type GuestCard, type VoteValue } from "../../_lib/guest/contract";
import { endsInTheDay } from "../../../../src/consumer/lib/night";
import { allGone, allGoneLine, closesLine, heroMeta, heroTitle, leadingPhoto, guestStage, takesAnswers, TIME_UP_LINE } from "../../_lib/guest/present";
import type { SelfChoice } from "../../_lib/guest/asSelf";
import { asStranger, signedInAs } from "../../_lib/guest/signedIn";
import { rememberLinkPlan } from "../../_lib/linkPlans";
import { formatPlanDate } from "../../_lib/format";
import { GuestExtras, type ExtrasLink } from "./Extras";
import { Frame } from "./Frame";
import { CheckIcon } from "./Icons";
import { Message, type MessageKind } from "./Message";
import { MyDataLink } from "./MyDataLink";
import { OwnWords } from "./OwnWords";
import { SignedInHere } from "./SignedInHere";
import { WhenReady } from "./WhenReady";
import { ComingPanel, Hero, NameField, NewOrganiser, Nudge, SimpleOptions, Thumb, VoteOptions, WhoIn } from "./Parts";
import { GuestAlbumSection, PlanYourOwn } from "./Album";
import { GuestSquareUpSection } from "./SquareUp";

const POLL_MS = 15_000;
/** Loaded with a signed-in person's first tap: a guest never downloads the sign-in. */
const AsSelf = dynamic(() => import("./AsSelf").then((m) => m.AsSelf));
/** Loaded only for someone signed in: is this plan already theirs? */
const AlreadyOnPlan = dynamic(() => import("./AlreadyOnPlan").then((m) => m.AlreadyOnPlan));

const joined = (c: GuestCard) => c.you != null;

/**
 * The guest plan page. No sign-up: the first tap joins the guest (a token in an httpOnly cookie),
 * and every answer is marked and saved at once. The server sends the first card, so the page is ready on load.
 */
export function GuestApp(props: { code: string; initial: GuestCard }) {
  return <WhenReady><GuestPage {...props} /></WhenReady>;
}

function GuestPage({ code, initial }: { code: string; initial: GuestCard }) {
  const [held, setCard] = useState<GuestCard | null>(initial);
  const [blocked, setBlocked] = useState<MessageKind | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** The place whose vote the error is about, so it is said beside it. */
  const [errorPitch, setErrorPitch] = useState<string | null>(null);
  /** The signed-in person is a member of this plan. */
  const [member, setMember] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const [name, setName] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  /** Votes and answers marked on screen and not yet saved. */
  const [saving, setSaving] = useState<Choice[]>([]);
  const [answerFailed, setAnswerFailed] = useState(false);
  /** Signed in here: their taps are theirs, not a guest's. `self` is the tap being sent as them. */
  const [me, setMe] = useState<ReturnType<typeof signedInAs>>(null);
  const [self, setSelf] = useState<SelfChoice | null>(null);
  /** They said this browser's guest is someone else: nothing of that guest's is shown or used. */
  const [notMe, setNotMe] = useState(false);
  const stranger = me !== null && notMe;
  const card = held && stranger ? asStranger(held) : held;
  const [queue] = useState(() => writeQueue(setSaving));
  const busyRef = useRef<string | null>(null);
  const cardRef = useRef<GuestCard | null>(initial);
  const apply = useCallback((next: GuestCard | null) => {
    cardRef.current = next;
    setCard(next);
  }, []);

  /** Read the card again after a refusal; a newer change makes the read out of date. */
  const reread = useCallback(() => queue.read(() => guestClient.card(code), apply), [code, apply, queue]);

  /** Shows why a change failed. `said` names what did not save. */
  const stop = useCallback((e: unknown, said = "", pitchId: string | null = null): Promise<void> | void => {
    setErrorPitch(pitchId);
    if (e instanceof GuestCallError) {
      // A wrong or ended token, or an ended link: drop the plan from the page, show only the message.
      if (e.code === "guest_token_invalid") { apply(null); setBlocked("bad_token"); return; }
      if (e.code === "link_gone") { apply(null); setBlocked("gone"); return; }
      setError(said + e.message);
      if (e.code === "plan_closed") return reread();
      return;
    }
    setError(`${said}That didn't work on our side. Try again in a moment.`);
  }, [apply, reread]);

  /** One change that is not a vote or an answer: its own control waits, and it takes its turn. */
  const run = useCallback(
    async (key: string, change: () => Promise<GuestCard>, after?: () => void) => {
      if (busyRef.current) return;
      busyRef.current = key;
      setBusy(key);
      setError(null);
      setNotice(null);
      setAnswerFailed(false);
      await queue.run(async () => {
        try {
          if (!cardRef.current) return; // the page is only a message now
          apply(await change());
          after?.();
        } catch (e) {
          await stop(e);
        } finally {
          busyRef.current = null;
          setBusy(null);
        }
      });
    },
    [stop, apply, queue],
  );

  /** A vote or an answer: marked at once, sent in turn, and put back if it does not save. */
  const choose = (choice: Choice) => {
    if (!card) return;
    // Read at the tap: they may have signed in or out in another tab since the page opened.
    if (signedInAs()) { setSelf(choice); return; }
    setError(null);
    setNotice(null);
    setAnswerFailed(false);
    void queue.choose(choiceKey(choice, card.mode), choice, async (newer, replaced) => {
      const prev = cardRef.current;
      if (!prev) return;
      let joinedCard: GuestCard | null = null;
      try {
        if (!prev.you) joinedCard = await guestClient.join(code, name.trim() || undefined);
        const sent = choice.kind === "vote" ? guestClient.vote(code, choice.pitchId, choice.value) : guestClient.answer(code, choice.state);
        const next = await sent.catch(async (e: unknown) => {
          // No reply, or a server fault: it may have saved. Read the card before saying it did not.
          if (!(e instanceof GuestCallError) || (e.status !== 0 && e.status < 500)) throw e;
          const now = await guestClient.card(code).catch(() => null);
          if (!now) throw e;
          if (savedOn(now, choice)) return now;
          apply(now);
          joinedCard = null; // the fresh card has it
          throw e;
        });
        apply(next);
        // No "You're in." while a "can't make it" tapped since is still on its way.
        if (choice.kind === "vote" && prev.you?.state !== "in" && next.you?.state === "in" && savingAnswer(newer()) !== "out") {
          if (next.mode === "simple") setCelebrate(true);
          else setNotice("You're in. Vote on the rest if you like.");
        }
      } catch (e) {
        if (joinedCard) apply(joinedCard); // they did join: say so
        // A newer tap that settles the same thing speaks for itself. An ended link or token is still acted on.
        const ended = e instanceof GuestCallError && (e.code === "guest_token_invalid" || e.code === "link_gone");
        if ((replaced() || overtaken(prev.mode, choice, newer())) && !ended) return;
        setAnswerFailed(choice.kind === "answer");
        const place = choice.kind === "vote" ? prev.options.find((o) => o.pitchId === choice.pitchId)?.name : undefined;
        await stop(e, place ? `Your vote for ${place} didn't save. ` : "", choice.kind === "vote" ? choice.pitchId : null);
      }
    });
  };

  const onIt = card?.you != null;

  // "Pitch a spot" and "Ask Tilly" show their own errors. Adding a place changes the plan, so it takes its turn.
  const link: ExtrasLink = {
    sayIn: () => choose({ kind: "answer", state: "in" }),
    act: async (key, work) => {
      if (busyRef.current) return undefined;
      busyRef.current = key;
      setBusy(key);
      setError(null);
      setNotice(null);
      setAnswerFailed(false);
      try {
        return await (key === "pitch" ? queue.run(work) : work());
      } finally {
        busyRef.current = null;
        setBusy(null);
      }
    },
    apply,
    reread: () => void reread(),
    stop,
  };

  const vote = (pitchId: string, value: VoteValue) => choose({ kind: "vote", pitchId, value });

  const answer = (state: "in" | "out") => choose({ kind: "answer", state });

  const takeSeat = () => void run("seat", () => guestClient.takeSeat(code));
  const leaveLine = () => void run("leave-line", () => guestClient.leaveLine(code));

  const saveName = (then?: () => void) => {
    const n = name.trim();
    if (!n) { then?.(); return; }
    void run("name", () => guestClient.rename(code, n), () => { setName(""); then?.(); });
  };

  // Remember the link in this browser, so someone with no account finds the plan again (Plans and Activity).
  // Once per link: the refreshes below must not move it up the list.
  useEffect(() => {
    if (!isEndedStatus(initial.status)) rememberLinkPlan({ code, title: heroTitle(initial), date: initial.date });
  }, [code]); // eslint-disable-line react-hooks/exhaustive-deps

  // eslint-disable-next-line react-hooks/set-state-in-effect -- the sign-in lives in browser storage, which the server cannot read
  useEffect(() => setMe(signedInAs()), [self]);

  // Totals and names refresh every 15 s while the page is open and looked at.
  useEffect(() => {
    if (blocked) return;
    const id = window.setInterval(() => {
      if (document.visibilityState !== "visible" || busyRef.current || !queue.idle()) return;
      void queue.read(() => guestClient.card(code), (c) => { if (!busyRef.current) apply(c); }, (e) => {
        if (e instanceof GuestCallError && (e.code === "guest_token_invalid" || e.code === "link_gone")) void stop(e);
      });
    }, POLL_MS);
    return () => window.clearInterval(id);
  }, [code, blocked, stop, apply, queue]);

  if (blocked || !card) return <Message kind={blocked ?? "unavailable"} code={code} />;
  if (self) return <AsSelf code={code} choice={self} notMe={notMe} onBack={() => { setSelf(null); void reread(); }} />;
  if (isEndedStatus(card.status)) return <Message kind={card.status === "cancelled" ? "called_off" : "ended"} code={code} by={card.organiser} joined={joined(card)} />;

  const decided = isDecidedStatus(card.status);
  const rsvpOnly = card.shape === "rsvp" || decided;
  const picked = card.options.find((o) => o.picked) ?? null;
  const closes = closesLine(card);
  const isIn = card.you?.state === "in";
  const nothingListed = allGone(card);
  const options = markedOptions(card, saving);
  const answering = savingAnswer(saving);
  const saidOut = card.you?.state === "out" && !saving.some((c) => c.kind === "vote");
  /** Said beside its place, when that place is on the page. */
  const failed = error && errorPitch && options.some((o) => o.pitchId === errorPitch) ? { pitchId: errorPitch, text: error } : null;
  const goneNote = nothingListed ? <p className="pg-note" role="status" data-testid="all-gone">{allGoneLine(card)}</p> : null;

  // A tap that is marked but not yet saved must not look saved.
  const savingLine = <p className="pg-saving" role="status">{saving.length > 0 ? <span>Saving your answer…</span> : null}</p>;
  const onPlan = me !== null && member;
  const asYou = onPlan ? (
    <div className="pg-panel" data-testid="on-plan" style={{ marginBottom: 12 }}>
      <p className="pg-label">You&apos;re on this plan</p>
      <div className="pg-center"><a className="pg-btn pg-btn--sm" href={`/plans/${card.planId}`}>Open the plan</a></div>
    </div>
  ) : me && takesAnswers(card) ? <SignedInHere firstName={me.firstName} guest={card.you?.firstName ?? null} busy={busy !== null || saving.length > 0} onMe={() => setSelf({ kind: "claim" })} onNotMe={() => setNotMe(true)} /> : null;

  const check = me ? <AlreadyOnPlan planId={card.planId} onFound={setMember} /> : null;

  // "You're in." (prototype: guest-done), once, right after the first tap in Simple mode.
  if (celebrate && isIn && !rsvpOnly) {
    return (
      <Frame>
        {savingLine}
        <section className="pg-done" data-testid="you-are-in" aria-live="polite">
          <span className="pg-tick"><CheckIcon size={30} /></span>
          <h1 className="pg-display">You&apos;re in.</h1>
          <p className="pg-lead">
            {picked ? `Your pick: ${picked.name}. ` : ""}{card.inCount} in so far.
          </p>
        </section>
        <div className="pg-section pg-pad">
          {card.you?.firstName === DEFAULT_GUEST_NAME ? <NameField value={name} onChange={setName} /> : null}
          <p className="pg-fn" style={{ marginTop: 8 }}>
            {card.organiser ?? "The organiser"} shares the winner in the group{closes ? ` when picks close` : " once picks are in"}. Changed your mind? Open the link again.
          </p>
          {error ? <p className="pg-error" role="alert">{error}</p> : null}
          <Nudge planId={card.planId} />
          <MyDataLink code={code} />
        </div>
        <div className="pg-dock">
          <button
            type="button"
            className="pg-btn pg-btn--tinted pg-btn--full"
            disabled={busy !== null}
            onClick={() => saveName(() => setCelebrate(false))}
          >
            Done
          </button>
        </div>
      </Frame>
    );
  }

  if (rsvpOnly) {
    return (
      <ItsOn code={code} card={card} busy={busy} saving={answering} error={error} name={name} setName={setName} onAnswer={answer} onSaveName={() => saveName()} onPlan={onPlan}>
        {check}
        {savingLine}
        {asYou}
        <LinePanel card={card} busy={busy} onTake={takeSeat} onLeave={leaveLine} />
        {takesAnswers(card) ? <GuestExtras code={code} card={card} busy={busy !== null || (!onIt && answering !== null)} link={link} /> : null}
      </ItsOn>
    );
  }

  return (
    <Frame bar="wide">
      {savingLine}
      <Hero card={card} photo={leadingPhoto(card.options)} />
      <div className="pg-section pg-pad">
        <NewOrganiser card={card} />
        {check}
        {asYou}
        {card.mode === "open" ? (
          <>
            {onPlan ? null : <ComingPanel card={card} saving={answering} onAnswer={answer} />}
            {error && answerFailed ? <p className="pg-error" role="alert">{error}</p> : null}
            <h2 className="pg-h2" style={{ marginTop: 24 }}>Which places work?</h2>
            {goneNote ?? <p className="pg-sub">{card.timeUpNoWinner ? TIME_UP_LINE : "Tap In, Maybe or Pass. Your votes save as you go."}</p>}
            <VoteOptions options={options} onVote={vote} failed={failed} />
            {nothingListed || card.votesHidden ? null : (
              <p className="pg-fn" style={{ marginTop: 12 }}>
                {VOTE_TOTALS_NOTE}
                {closes ? ` ${closes}.` : ""}
              </p>
            )}
          </>
        ) : (
          <>
            <h2 className="pg-h2">Which works for you?</h2>
            {goneNote ?? (
              <p className="pg-sub">
                {!card.options.length ? "The places are on their way." : card.timeUpNoWinner ? TIME_UP_LINE : isIn ? "You're in. Tap another place to change your pick." : "One tap. You're in, and that's your pick."}
              </p>
            )}
            <SimpleOptions options={options} onVote={vote} failed={failed} />
            {/* With no place to tap, in or out is asked on its own: it is also the way back in. */}
            {nothingListed || !card.options.length ? (
              <ComingPanel card={card} saving={answering} onAnswer={answer} />
            ) : saidOut ? (
              <p className="pg-note" role="status" data-testid="you-cant">You told {card.organiser ?? "the organiser"} you can&apos;t make it. Tap a place if that changes.</p>
            ) : (
              <div className="pg-center">
                <button type="button" className={answering === "out" ? "pg-btn pg-btn--plain pg-btn--out" : "pg-btn pg-btn--plain"} aria-pressed={answering === "out" || undefined} onClick={() => answer("out")}>I can&apos;t make it</button>
              </div>
            )}
            {closes ? <p className="pg-fn" style={{ marginTop: 8, textAlign: "center" }}>{closes}.</p> : null}
          </>
        )}
        {card.votesHidden ? <p className="pg-fn" style={{ marginTop: 8 }} data-testid="votes-hidden">Votes are hidden until the vote closes.</p> : null}
        <LinePanel card={card} busy={busy} onTake={takeSeat} onLeave={leaveLine} />
        {notice ? <p className="pg-note" role="status">{notice}</p> : null}
        {error && !failed && !(card.mode === "open" && answerFailed) ? <p className="pg-error" role="alert">{error}</p> : null}
        <GuestExtras code={code} card={card} busy={busy !== null || (!onIt && answering !== null)} link={link} />
        {card.names ? <div style={{ marginTop: 20 }}><WhoIn card={card} /></div> : null}
        {onIt && card.you?.firstName === DEFAULT_GUEST_NAME ? (
          <div style={{ marginTop: 12 }}>
            <NameField inPanel value={name} onChange={setName} onSave={() => saveName()} saving={busy !== null} />
          </div>
        ) : null}
        {isIn ? <Nudge planId={card.planId} /> : null}
        {onIt ? <MyDataLink code={code} /> : null}
      </div>
    </Frame>
  );
}

const ORDINAL = ["First", "Second", "Third", "Fourth", "Fifth"];
const clockOf = (iso: string) => new Date(iso).toLocaleTimeString("en-KE", { hour: "numeric", minute: "2-digit", timeZone: "Africa/Nairobi" });

/** T36: the plan has its most people going and this guest waits in line, or has a seat offered. */
export function LinePanel({ card, busy, onTake, onLeave }: { card: GuestCard; busy: string | null; onTake: () => void; onLeave: () => void }) {
  const you = card.seats?.you;
  if (!you) return null;
  const place = `${ORDINAL[you.position - 1] ?? `${you.position}th`} in line`;
  return (
    <div className="pg-note" role="status" data-testid="in-line" style={{ marginTop: 12 }}>
      {you.offerUntil ? (
        <>
          <p>A seat came free. It&apos;s yours until {clockOf(you.offerUntil)}.</p>
          <div className="pg-center" style={{ marginTop: 8 }}>
            <button type="button" className="pg-btn pg-btn--tinted" disabled={busy !== null} onClick={onTake}>Take the seat</button>
            <button type="button" className="pg-btn pg-btn--plain" disabled={busy !== null} onClick={onLeave}>Not this time</button>
          </div>
        </>
      ) : (
        <>
          <p>The plan is full{card.seats?.limit != null ? ` (most ${card.seats.limit} people)` : ""}. You&apos;re {place.toLowerCase()}. If someone can&apos;t go, the first in line moves up.</p>
          <div className="pg-center" style={{ marginTop: 8 }}>
            <button type="button" className="pg-btn pg-btn--plain" disabled={busy !== null} onClick={onLeave}>Leave the line</button>
          </div>
        </>
      )}
    </div>
  );
}

/** A locked plan, or an RSVP plan: the winner, when, who is coming, and in or can't. */
export function ItsOn({ code, card, busy, saving = null, error, name, setName, onAnswer, onSaveName, onPlan = false, children }: {
  code: string; card: GuestCard; busy: string | null; saving?: "in" | "out" | null; error: string | null; name: string; setName: (v: string) => void;
  onAnswer: (s: "in" | "out") => void; onSaveName: () => void; /** A member: they answer on the plan itself. */ onPlan?: boolean; children?: ReactNode;
}) {
  const w = card.winner;
  const rsvp = card.shape === "rsvp";
  // The night is on until 6am. "Happened" says only that somebody was there.
  const stage = guestStage(card);
  const over = stage === "over";
  // One that ends in the day is past in words from its planned end (lib/night.ts).
  const ended = stage === "ended";
  const planEnd = ended || (stage === "late" && !!card.window);
  const byDay = endsInTheDay({ agreedWindow: card.window });
  const happened = card.status === "happened";
  const who = card.organiser ?? "The organiser";
  // Once its planned end has passed nobody is asked if they are coming.
  const open = takesAnswers(card) && !over && !ended && stage !== "late";
  const changed = card.status === "happened" ? null : eventStatusWord(w?.eventStatus);
  // The place closed after the decision. A guest gets no message, so this page is where they learn it.
  const placeStatus = card.status === "happened" ? null : w?.placeStatus;
  const shut = w ? placeShutNotice(w.name, placeStatus, card.organiser ?? "the organiser") : null;
  const off = eventOffHeadline(w?.eventStatus) ?? placeShutHeadline(placeStatus);
  const when = card.window ? heroTitle({ ...card, title: null }) : card.date ? formatPlanDate(card.date) : null;
  return (
    <Frame>
      <section className="pg-done" data-testid="its-on" aria-live="polite">
        {off ? null : <span className="pg-tick"><CheckIcon size={30} /></span>}
        <h1 className="pg-display">{off ?? (ended || (over && byDay) ? "It was on." : over ? "That was the night." : stage === "started" ? "The night has started." : rsvp && stage !== "on" && stage !== "late" ? "You're invited." : "It's on.")}</h1>
        <p className="pg-lead">{shut ? shut : off ? `Check with ${card.organiser ?? "the organiser"} before you go.` : over ? (!happened ? `${who}'s plan is over.` : card.you ? "Add your photos to the album below." : `${who}'s plan has happened.`) : stage === "started" ? `${who}'s plan has started.` : planEnd ? "The planned end has passed." : stage === "on" || stage === "late" ? `${who}'s plan is on now.` : rsvp ? `${card.organiser ?? "A friend"} has it sorted.` : `${card.organiser ?? "The organiser"}'s plan is decided.`}</p>
      </section>
      <div className="pg-section pg-pad">
        <NewOrganiser card={card} />
        {changed ? <p className="pg-note" role="alert" data-testid="event-changed" style={{ marginBottom: 12 }}>{changed}. The event page says so now. Check with {card.organiser ?? "the organiser"} before you go.</p> : null}
        {w ? (
          <div className="pg-opt pg-opt--vote">
            <Thumb url={w.photoUrl} />
            <div className="pg-opt-body">
              <p className="pg-opt-name">{w.name}</p>
              {isMadeUpVenueName(w.name) ? <p className="pg-opt-meta">{MADE_UP_VENUE}</p> : null}
              {w.meta ? <p className="pg-opt-meta">{w.meta}</p> : null}
              {when ? <p className="pg-opt-count">{when}{card.area ? ` · ${card.area}` : ""}</p> : null}
              {w.why ? <p className="pg-opt-meta">{w.why}</p> : null}
            </div>
          </div>
        ) : (
          <p className="pg-sub">{heroMeta(card)}</p>
        )}
        {/* pt40: this guest's part of the bill, once someone has put them in a split. Up here, so it is not missed. */}
        {isDecidedStatus(card.status) && card.you ? <GuestSquareUpSection code={code} /> : null}
        {/* In, out, a join and a name stay open after the lock; a happened plan takes nothing. */}
        {open && onPlan ? null : open ? (
          <div style={{ marginTop: 16 }}><ComingPanel card={card} saving={saving} onAnswer={onAnswer} /></div>
        ) : (
          <p className="pg-sub" style={{ marginTop: 16 }} data-testid="answers-closed">
            Answers are closed. {card.you?.state === "out" || over || ended || stage === "started" ? "" : `Message ${card.organiser ?? "the organiser"} if your plans change.`}
          </p>
        )}
        {error ? <p className="pg-error" role="alert">{error}</p> : null}
        {children}
        {/* plan/25: a guest can take back what they typed after the night too. */}
        {card.iDecide?.words?.mine ? <div style={{ marginTop: 12 }}><OwnWords code={code} text={card.iDecide.words.mine} who={card.organiser ?? "The organiser"} /></div> : null}
        {card.names ? <div style={{ marginTop: 12 }}><WhoIn card={card} /></div> : null}
        {takesAnswers(card) && card.you && card.you.firstName === DEFAULT_GUEST_NAME ? (
          <div style={{ marginTop: 12 }}>
            <NameField inPanel value={name} onChange={setName} onSave={onSaveName} saving={busy !== null} />
          </div>
        ) : null}
        {/* pt41: the night does not end with a dead link: the album (joined guests), then plan your own. */}
        {happened && card.you ? <GuestAlbumSection code={code} /> : null}
        {happened || over ? <PlanYourOwn /> : card.you?.state === "in" ? <Nudge planId={card.planId} /> : null}
        {card.you ? <MyDataLink code={code} /> : null}
      </div>
    </Frame>
  );
}


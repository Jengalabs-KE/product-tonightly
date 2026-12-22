"use client";

import { VOTE_TOTALS_NOTE, eventOffHeadline, eventStatusWord } from "@tonightly/contracts";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { GuestCallError, guestClient } from "../../_lib/guest/client";
import { DEFAULT_GUEST_NAME, isDecidedStatus, isEndedStatus, type GuestCard, type VoteValue } from "../../_lib/guest/contract";
import { allGone, allGoneLine, closesLine, heroMeta, heroTitle, leadingPhoto, takesAnswers } from "../../_lib/guest/present";
import { formatPlanDate } from "../../_lib/format";
import { GuestExtras, type ExtrasLink } from "./Extras";
import { Frame } from "./Frame";
import { CheckIcon } from "./Icons";
import { Message, type MessageKind } from "./Message";
import { ComingPanel, Hero, NameField, Nudge, SimpleOptions, Thumb, VoteOptions, WhoIn } from "./Parts";
import { GuestAlbumSection, PlanYourOwn } from "./Album";
import { GuestSquareUpSection } from "./SquareUp";

const POLL_MS = 15_000;

/**
 * The guest plan page. No sign-up: the first tap joins the guest (a token in an httpOnly cookie),
 * and every answer is saved at once. The server sends the first card, so the page is ready on load.
 */
export function GuestApp({ code, initial }: { code: string; initial: GuestCard }) {
  const [card, setCard] = useState<GuestCard | null>(initial);
  const [blocked, setBlocked] = useState<MessageKind | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [celebrate, setCelebrate] = useState(false);
  const [name, setName] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const busyRef = useRef<string | null>(null);
  const cardRef = useRef<GuestCard | null>(initial);
  const apply = useCallback((next: GuestCard | null) => {
    cardRef.current = next;
    setCard(next);
  }, []);

  const stop = useCallback((e: unknown): void => {
    if (e instanceof GuestCallError) {
      // A wrong or ended token, or an ended link: drop the plan from the page, show only the message.
      if (e.code === "guest_token_invalid") { apply(null); setBlocked("bad_token"); return; }
      if (e.code === "link_gone") { apply(null); setBlocked("gone"); return; }
      setError(e.message);
      if (e.code === "plan_closed") void guestClient.card(code).then(apply, () => undefined);
      return;
    }
    setError("That didn't work on our side. Try again in a moment.");
  }, [code, apply]);

  /** Runs one change: joins first when this browser has not joined, and keeps taps from overlapping. */
  const run = useCallback(
    async (key: string, change: () => Promise<GuestCard>, after?: (prev: GuestCard, next: GuestCard) => void) => {
      if (busyRef.current) return;
      busyRef.current = key;
      setBusy(key);
      setError(null);
      setNotice(null);
      try {
        const prev = cardRef.current;
        const next = await change();
        apply(next);
        if (prev && after) after(prev, next);
      } catch (e) {
        stop(e);
      } finally {
        busyRef.current = null;
        setBusy(null);
      }
    },
    [stop, apply],
  );

  const joined = card?.you != null;

  // "Pitch a spot" and "Ask Tilly" share the one-change-at-a-time rule and show their own errors.
  const link: ExtrasLink = {
    sayIn: () => answer("in"),
    act: async (key, work) => {
      if (busyRef.current) return undefined;
      busyRef.current = key;
      setBusy(key);
      setError(null);
      setNotice(null);
      try {
        return await work();
      } finally {
        busyRef.current = null;
        setBusy(null);
      }
    },
    apply,
    stop,
  };

  const vote = (pitchId: string, value: VoteValue) =>
    void run(`vote:${pitchId}:${value}`, async () => {
      if (!joined) await guestClient.join(code, name.trim() || undefined);
      return guestClient.vote(code, pitchId, value);
    }, (prev, next) => {
      const wasIn = prev.you?.state === "in";
      if (!wasIn && next.you?.state === "in") {
        if (next.mode === "simple") setCelebrate(true);
        else setNotice("You're in. Vote on the rest if you like.");
      }
    });

  const answer = (state: "in" | "out") =>
    void run(`answer:${state}`, async () => {
      if (!joined) await guestClient.join(code, name.trim() || undefined);
      return guestClient.answer(code, state);
    });

  const takeSeat = () => void run("seat", () => guestClient.takeSeat(code));
  const leaveLine = () => void run("leave-line", () => guestClient.leaveLine(code));

  const saveName = (then?: () => void) => {
    const n = name.trim();
    if (!n) { then?.(); return; }
    void run("name", () => guestClient.rename(code, n), () => { setName(""); then?.(); });
  };

  // Totals and names refresh every 15 s while the page is open and looked at.
  useEffect(() => {
    if (blocked) return;
    const id = window.setInterval(() => {
      if (document.visibilityState !== "visible" || busyRef.current) return;
      guestClient.card(code).then((c) => { if (!busyRef.current) apply(c); }, (e) => {
        if (e instanceof GuestCallError && (e.code === "guest_token_invalid" || e.code === "link_gone")) stop(e);
      });
    }, POLL_MS);
    return () => window.clearInterval(id);
  }, [code, blocked, stop, apply]);

  if (blocked || !card) return <Message kind={blocked ?? "unavailable"} code={code} />;
  if (isEndedStatus(card.status)) return <Message kind={card.status === "cancelled" ? "called_off" : "ended"} code={code} />;

  const decided = isDecidedStatus(card.status);
  const rsvpOnly = card.shape === "rsvp" || decided;
  const picked = card.options.find((o) => o.picked) ?? null;
  const closes = closesLine(card);
  const isIn = card.you?.state === "in";
  const nothingListed = allGone(card);
  const goneNote = nothingListed ? <p className="pg-note" role="status" data-testid="all-gone">{allGoneLine(card)}</p> : null;

  // "You're in." (prototype: guest-done), once, right after the first tap in Simple mode.
  if (celebrate && isIn && !rsvpOnly) {
    return (
      <Frame>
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
            {card.organiser ?? "The organiser"} shares the winner in the group{card.cutoff ? ` when picks close` : " once picks are in"}. Changed your mind? Open the link again.
          </p>
          {error ? <p className="pg-error" role="alert">{error}</p> : null}
          <Nudge planId={card.planId} />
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
      <ItsOn code={code} card={card} busy={busy} error={error} name={name} setName={setName} onAnswer={answer} onSaveName={() => saveName()}>
        <LinePanel card={card} busy={busy} onTake={takeSeat} onLeave={leaveLine} />
        {takesAnswers(card) ? <GuestExtras code={code} card={card} busy={busy !== null} link={link} /> : null}
      </ItsOn>
    );
  }

  return (
    <Frame bar="wide">
      <Hero card={card} photo={leadingPhoto(card.options)} />
      <div className="pg-section pg-pad">
        {card.mode === "open" ? (
          <>
            <ComingPanel card={card} busy={busy} onAnswer={answer} />
            <h2 className="pg-h2" style={{ marginTop: 24 }}>Which places work?</h2>
            {goneNote ?? <p className="pg-sub">Tap In, Maybe or Pass. Your votes save as you go.</p>}
            <VoteOptions options={card.options} busy={busy} onVote={vote} />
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
                {isIn ? "You're in. Tap another place to change your pick." : "One tap. You're in, and that's your pick."}
              </p>
            )}
            <SimpleOptions options={card.options} busy={busy} onVote={vote} out={card.you?.state === "out"} />
            {/* With no place to tap, in or out is asked on its own: it is also the way back in. */}
            {nothingListed ? (
              <ComingPanel card={card} busy={busy} onAnswer={answer} />
            ) : card.you?.state === "out" ? (
              <p className="pg-note" role="status" data-testid="you-cant">You told {card.organiser ?? "the organiser"} you can&apos;t make it. Tap a place if that changes.</p>
            ) : (
              <div className="pg-center">
                <button type="button" className="pg-btn pg-btn--plain" disabled={busy !== null} onClick={() => answer("out")}>I can&apos;t make it</button>
              </div>
            )}
            {closes ? <p className="pg-fn" style={{ marginTop: 8, textAlign: "center" }}>{closes}.</p> : null}
          </>
        )}
        {card.votesHidden ? <p className="pg-fn" style={{ marginTop: 8 }} data-testid="votes-hidden">Votes are hidden until the vote closes.</p> : null}
        <LinePanel card={card} busy={busy} onTake={takeSeat} onLeave={leaveLine} />
        {notice ? <p className="pg-note" role="status">{notice}</p> : null}
        {error ? <p className="pg-error" role="alert">{error}</p> : null}
        <GuestExtras code={code} card={card} busy={busy !== null} link={link} />
        {card.names ? <div style={{ marginTop: 20 }}><WhoIn card={card} /></div> : null}
        {joined && card.you?.firstName === DEFAULT_GUEST_NAME ? (
          <div style={{ marginTop: 12 }}>
            <NameField inPanel value={name} onChange={setName} onSave={() => saveName()} saving={busy !== null} />
          </div>
        ) : null}
        {isIn ? <Nudge planId={card.planId} /> : null}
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
export function ItsOn({ code, card, busy, error, name, setName, onAnswer, onSaveName, children }: {
  code: string; card: GuestCard; busy: string | null; error: string | null; name: string; setName: (v: string) => void;
  onAnswer: (s: "in" | "out") => void; onSaveName: () => void; children?: ReactNode;
}) {
  const w = card.winner;
  const rsvp = card.shape === "rsvp";
  const open = takesAnswers(card);
  const changed = card.status === "happened" ? null : eventStatusWord(w?.eventStatus);
  const off = card.status === "happened" ? null : eventOffHeadline(w?.eventStatus);
  const when = card.window ? heroTitle({ ...card, title: null }) : card.date ? formatPlanDate(card.date) : null;
  return (
    <Frame>
      <section className="pg-done" data-testid="its-on" aria-live="polite">
        {off ? null : <span className="pg-tick"><CheckIcon size={30} /></span>}
        <h1 className="pg-display">{off ?? (card.status === "happened" ? "That was the night." : rsvp ? "You're invited." : "It's on.")}</h1>
        <p className="pg-lead">{off ? `Check with ${card.organiser ?? "the organiser"} before you go.` : card.status === "happened" ? (card.you ? "Add your photos to the album below." : `${card.organiser ?? "The organiser"}'s plan has happened.`) : rsvp ? `${card.organiser ?? "A friend"} has it sorted.` : `${card.organiser ?? "The organiser"} locked the plan.`}</p>
      </section>
      <div className="pg-section pg-pad">
        {changed ? <p className="pg-note" role="alert" data-testid="event-changed" style={{ marginBottom: 12 }}>{changed}. The event page says so now. Check with {card.organiser ?? "the organiser"} before you go.</p> : null}
        {w ? (
          <div className="pg-opt" style={{ gridTemplateColumns: "auto 1fr" }}>
            <Thumb url={w.photoUrl} />
            <div className="pg-opt-body">
              <p className="pg-opt-name">{w.name}</p>
              {w.meta ? <p className="pg-opt-meta">{w.meta}</p> : null}
              {when ? <p className="pg-opt-count">{when}{card.area ? ` · ${card.area}` : ""}</p> : null}
              {w.why ? <p className="pg-opt-meta">{w.why}</p> : null}
            </div>
          </div>
        ) : (
          <p className="pg-sub">{heroMeta(card)}</p>
        )}
        {/* In, out, a join and a name stay open after the lock; a happened plan takes nothing. */}
        {open ? (
          <div style={{ marginTop: 16 }}><ComingPanel card={card} busy={busy} onAnswer={onAnswer} /></div>
        ) : (
          <p className="pg-sub" style={{ marginTop: 16 }} data-testid="answers-closed">
            Answers are closed. {card.you?.state === "out" ? "" : `Message ${card.organiser ?? "the organiser"} if your plans change.`}
          </p>
        )}
        {error ? <p className="pg-error" role="alert">{error}</p> : null}
        {children}
        {card.names ? <div style={{ marginTop: 12 }}><WhoIn card={card} /></div> : null}
        {open && card.you && card.you.firstName === DEFAULT_GUEST_NAME ? (
          <div style={{ marginTop: 12 }}>
            <NameField inPanel value={name} onChange={setName} onSave={onSaveName} saving={busy !== null} />
          </div>
        ) : null}
        {/* pt40: this guest's part of the bill, once someone has put them in a split. */}
        {isDecidedStatus(card.status) && card.you ? <GuestSquareUpSection code={code} /> : null}
        {/* pt41: the night does not end with a dead link: the album (joined guests), then plan your own. */}
        {card.status === "happened" && card.you ? <GuestAlbumSection code={code} /> : null}
        {card.status === "happened" ? <PlanYourOwn /> : card.you?.state === "in" ? <Nudge planId={card.planId} /> : null}
      </div>
    </Frame>
  );
}


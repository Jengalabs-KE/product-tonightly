"use client";

/**
 * "Pitch a spot" and "Ask Tilly" on the guest plan page. The two panels are plain: everything they
 * show comes in as props. `GuestExtras` holds their state and makes the calls.
 */
import { useState } from "react";
import { GuestCallError, guestClient } from "../../_lib/guest/client";
import {
  isDecidedStatus, MAX_QUESTION, MAX_SPOT_QUERY,
  type AskAnswer, type AskPick, type GuestCard, type PitchTarget, type Spot, type Suggest,
} from "../../_lib/guest/contract";

/** What the page gives the two actions. */
export type ExtrasLink = {
  /** The page's own "I'm in": the only thing here that joins a visitor to the plan. */
  sayIn: () => void;
  /** One change at a time; the answer is undefined when another change is still running. */
  act: <T>(key: string, work: () => Promise<T>) => Promise<T | undefined>;
  apply: (card: GuestCard) => void;
  /** Read the card again, dropped if a change has been made since. */
  reread: () => void;
  /** An ended link or token: the page shows only that message. */
  stop: (e: unknown) => void;
};

/** Why a place cannot be suggested now, in plain words. Null when it can. */
export function suggestLine(card: Pick<GuestCard, "suggest" | "organiser" | "status" | "options">): string | null {
  const who = card.organiser ?? "the organiser";
  // The card does not say which option is this guest's, so with any gone it does not claim theirs is listed.
  const anyGone = card.options.some((o) => o.gone);
  const lines: Record<Suggest, string | null> = {
    open: null,
    used: anyGone ? "You've already suggested one. It's one each." : "Your place is on the list. It's one each.",
    out: "Say you're in to suggest a place.",
    full: `The list is full. Tell ${who} your idea.`,
    organiser: `${card.organiser ?? "The organiser"} picks the places on this plan.`,
    closed: isDecidedStatus(card.status) ? "The plan is decided, so suggestions are closed." : "Suggestions are closed.",
  };
  return card.suggest ? lines[card.suggest] : null;
}

/**
 * A visitor who has not joined. Joining counts them as in, so searching or asking never does it
 * quietly: they say they're in first.
 */
export function JoinFirstPanel({ card, busy, onIn }: { card: GuestCard; busy: boolean; onIn: () => void }) {
  const why = suggestLine(card);
  return (
    <section className="pg-panel" data-testid="join-first">
      <h3 className="pg-label">{why ? "Ask Tilly" : "Pitch a spot and ask Tilly"}</h3>
      <p className="pg-sub">{why ? `${why} Say you're in to ask Tilly.` : "Say you're in to add a place or ask Tilly."}</p>
      <div className="pg-center"><button type="button" className="pg-btn pg-btn--sm pg-btn--tinted" disabled={busy} onClick={onIn}>I&apos;m in</button></div>
    </section>
  );
}

export type SuggestView = { open: boolean; query: string; spots: Spot[] | null; error: string | null; added: string | null };
export const SUGGEST_START: SuggestView = { open: false, query: "", spots: null, error: null, added: null };

export function SuggestPanel({ card, view, busy, onOpen, onQuery, onFind, onPick }: {
  card: GuestCard; view: SuggestView; busy: boolean;
  onOpen: () => void; onQuery: (q: string) => void; onFind: () => void; onPick: (spot: Spot) => void;
}) {
  const why = suggestLine(card);
  return (
    <section className="pg-panel" data-testid="suggest">
      <h3 className="pg-label">Pitch a spot</h3>
      {view.added ? <p className="pg-note" role="status">{view.added} is on the list.</p> : null}
      {why ? (
        <p className="pg-sub" data-testid="suggest-why">{why}</p>
      ) : !view.open ? (
        <>
          <p className="pg-sub">Know somewhere good? Add one place for the group.</p>
          <div className="pg-center"><button type="button" className="pg-btn pg-btn--sm pg-btn--tinted" onClick={onOpen}>Suggest a place</button></div>
        </>
      ) : (
        <>
          <form className="pg-find" onSubmit={(e) => { e.preventDefault(); onFind(); }}>
            <input
              className="pg-input" aria-label="Name of the place" placeholder="Name of the place" value={view.query}
              maxLength={MAX_SPOT_QUERY} enterKeyHint="search" onChange={(e) => onQuery(e.target.value)}
            />
            <button type="submit" className="pg-btn pg-btn--sm" disabled={busy || view.query.trim().length < 2}>Find</button>
          </form>
          {view.spots && view.spots.length === 0 ? (
            <p className="pg-sub" role="status">We don&apos;t have a place by that name. Try part of the name.</p>
          ) : null}
          {view.spots && view.spots.length > 0 ? (
            <ul className="pg-list">
              {view.spots.map((s) => (
                <li key={s.placeId} className="pg-item">
                  <div className="pg-grow">
                    <p className="pg-opt-name">{s.name}</p>
                    {s.meta ? <p className="pg-opt-meta">{s.meta}</p> : null}
                  </div>
                  <button type="button" className="pg-btn pg-btn--sm pg-btn--tinted" disabled={busy} onClick={() => onPick(s)} aria-label={`Add ${s.name}`}>Add</button>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      )}
      {view.error ? <p className="pg-error" role="alert">{view.error}</p> : null}
    </section>
  );
}

export type AskView = { question: string; answer: AskAnswer | null; error: string | null; asking: boolean };
export const ASK_START: AskView = { question: "", answer: null, error: null, asking: false };

export function AskPanel({ card, view, busy, onQuestion, onAsk, onPick }: {
  card: GuestCard; view: AskView; busy: boolean;
  onQuestion: (q: string) => void; onAsk: () => void; onPick: (pick: AskPick) => void;
}) {
  const canAdd = card.suggest === "open";
  return (
    <section className="pg-panel" data-testid="ask-tilly">
      <h3 className="pg-label">Ask Tilly</h3>
      <p className="pg-sub">Free. Tilly looks {card.area ? `around ${card.area}` : "near the plan"} for this plan&apos;s time.</p>
      <form className="pg-find" onSubmit={(e) => { e.preventDefault(); onAsk(); }}>
        <input
          className="pg-input" aria-label="Your question for Tilly" placeholder="Somewhere with a rooftop?" value={view.question}
          maxLength={MAX_QUESTION} enterKeyHint="send" onChange={(e) => onQuestion(e.target.value)}
        />
        <button type="submit" className="pg-btn pg-btn--sm" disabled={busy || view.question.trim().length < 2}>Ask</button>
      </form>
      {view.asking ? <p className="pg-sub" role="status">Tilly is looking…</p> : null}
      {view.answer ? (
        <div aria-live="polite" data-testid="ask-answer">
          <p className="pg-note">{view.answer.message}</p>
          {view.answer.picks.length > 0 ? (
            <ul className="pg-list">
              {view.answer.picks.map((p) => (
                <li key={p.refId} className="pg-item">
                  <div className="pg-grow">
                    <p className="pg-opt-name">{p.name}</p>
                    {p.meta ? <p className="pg-opt-meta">{p.meta}</p> : null}
                    {p.cautions.map((c) => <p key={c} className="pg-opt-meta">{c}</p>)}
                  </div>
                  {canAdd ? (
                    <button type="button" className="pg-btn pg-btn--sm pg-btn--tinted" disabled={busy} onClick={() => onPick(p)} aria-label={`Add ${p.name}`}>Add</button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
          {view.answer.picks.length > 0 && view.answer.goodToKnow?.length ? (
            <div data-testid="good-to-know">{view.answer.goodToKnow.map((l) => <p key={l} className="pg-fn">{l}</p>)}</div>
          ) : null}
        </div>
      ) : null}
      {view.error ? <p className="pg-error" role="alert">{view.error}</p> : null}
    </section>
  );
}

const said = (e: unknown): string => (e instanceof GuestCallError ? e.message : "That didn't work on our side. Try again in a moment.");
const ended = (e: unknown): boolean => e instanceof GuestCallError && (e.code === "guest_token_invalid" || e.code === "link_gone");

/** Both actions for one plan. An API without them sends no `suggest`, and then neither shows. */
export function GuestExtras({ code, card, busy, link }: { code: string; card: GuestCard; busy: boolean; link: ExtrasLink }) {
  const [suggest, setSuggest] = useState<SuggestView>(SUGGEST_START);
  const [ask, setAsk] = useState<AskView>(ASK_START);

  if (!card.suggest) return null;
  if (!card.you) return <div className="pg-extras"><JoinFirstPanel card={card} busy={busy} onIn={link.sayIn} /></div>;

  /** A refusal stays in its panel; the card is read again so the page shows what is true now. */
  const failed = (e: unknown, show: (message: string) => void) => {
    if (ended(e)) { link.stop(e); return; }
    show(said(e));
    if (e instanceof GuestCallError && (e.code === "plan_closed" || e.code === "conflict")) {
      link.reread();
    }
  };

  const find = () => {
    const q = suggest.query.trim();
    if (q.length < 2) return;
    setSuggest((v) => ({ ...v, error: null, added: null }));
    link.act("spots", async () => {
      const spots = await guestClient.spots(code, q);
      setSuggest((v) => ({ ...v, spots }));
    }).catch((e) => failed(e, (error) => setSuggest((v) => ({ ...v, error }))));
  };

  const add = (target: PitchTarget, name: string, show: (message: string) => void) => {
    link.act("pitch", async () => {
      link.apply(await guestClient.pitch(code, target));
      setSuggest({ ...SUGGEST_START, added: name });
    }).catch((e) => failed(e, show));
  };

  const send = () => {
    const q = ask.question.trim();
    if (q.length < 2) return;
    link.act("ask", async () => {
      setAsk((v) => ({ ...v, answer: null, error: null, asking: true }));
      const answer = await guestClient.ask(code, q);
      setAsk((v) => ({ ...v, answer, asking: false }));
    }).catch((e) => failed(e, (error) => setAsk((v) => ({ ...v, error, asking: false }))));
  };

  return (
    <div className="pg-extras">
      <SuggestPanel
        card={card} view={suggest} busy={busy}
        onOpen={() => setSuggest((v) => ({ ...v, open: true, added: null }))}
        onQuery={(query) => setSuggest((v) => ({ ...v, query, spots: null, error: null }))}
        onFind={find}
        onPick={(s) => add({ placeId: s.placeId }, s.name, (error) => setSuggest((v) => ({ ...v, error })))}
      />
      <AskPanel
        card={card} view={ask} busy={busy}
        onQuestion={(question) => setAsk((v) => ({ ...v, question }))}
        onAsk={send}
        onPick={(p) => add(p.kind === "place" ? { placeId: p.refId } : { eventId: p.refId }, p.name, (error) => setAsk((v) => ({ ...v, error })))}
      />
    </div>
  );
}

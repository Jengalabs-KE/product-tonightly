"use client";

/**
 * "In your own words" on the guest page of an "I decide" plan. The text is only ever drawn as text by
 * React: nothing here makes a link of it, formats it or reads it. `tidyWords` and `wordCount` are the
 * API's own, so the count beside the box is the count that is checked.
 */
import { useState } from "react";
import { GUEST_WORDS_KEEP_DAYS, GUEST_WORDS_MAX, GUEST_WORDS_PER_PLAN, REPORT_KEEP_YEARS, tidyWords, wordCount } from "@tonightly/contracts";
import { BROKE, GuestCallError, guestClient } from "../../_lib/guest/client";
import type { GuestCard } from "../../_lib/guest/contract";

/** What this guest typed, as it is kept. `dir="auto"` so right-to-left words read as they should. */
export const TypedText = ({ text }: { text: string }) => <p className="pg-typed" dir="auto" data-testid="my-words">{text}</p>;

/** Who sees it, for how long, and what not to type: read before typing. */
export function WordsNote({ who, id }: { who: string; id: string }) {
  return (
    <p className="pg-fn pg-words-note" id={id}>
      {who} sees this, with your first name or &ldquo;Guest&rdquo;. Other people on the plan don&apos;t. It is deleted {GUEST_WORDS_KEEP_DAYS} days after the plan&apos;s date, or when you delete it. If it is reported, our safety desk keeps a copy for {REPORT_KEEP_YEARS} years. <b>Please do not add phone numbers or private details.</b>
    </p>
  );
}

export function WordsField({ who, value, mine, left, busy, onChange, onSend }: {
  who: string; value: string; mine: string | null; left: number; busy: boolean; onChange: (v: string) => void; onSend: (text: string) => void;
}) {
  if (left <= 0) return <p className="pg-sub" role="status">You have typed {GUEST_WORDS_PER_PLAN} suggestions on this plan, and that is the most.</p>;
  const text = tidyWords(value);
  const n = wordCount(text);
  const over = n - GUEST_WORDS_MAX;
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSend(text); }}>
      <WordsNote who={who} id="pg-words-note" />
      <textarea className="pg-input pg-words" rows={3} aria-label="Your suggestion, in your own words" aria-describedby="pg-words-note pg-words-count" aria-invalid={over > 0 || undefined}
        value={value} onChange={(e) => onChange(e.target.value)} />
      <p className={over > 0 ? "pg-error" : "pg-fn"} id="pg-words-count" aria-live="polite">{over > 0 ? `${over} too many. Keep it to ${GUEST_WORDS_MAX} characters.` : `${n} of ${GUEST_WORDS_MAX}`}</p>
      <div className="pg-center"><button type="submit" className="pg-btn pg-btn--sm" disabled={busy || n === 0 || over > 0 || text === mine}>{mine ? "Save the change" : "Send my suggestion"}</button></div>
      {left < GUEST_WORDS_PER_PLAN ? <p className="pg-fn">You can type {left} more on this plan.</p> : null}
    </form>
  );
}

/** Once suggestions are closed (it's on, off or over), or after a No: what they typed, and Delete. */
export function OwnWords({ code, text, who, onCard }: { code: string; text: string; who: string; onCard?: (c: GuestCard) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleted, setDeleted] = useState(false);
  if (deleted) return <div className="pg-panel" data-testid="own-words"><p className="pg-sub" role="status">Your suggestion is deleted.</p></div>;
  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      const card = await guestClient.deleteWords(code);
      setDeleted(true);
      onCard?.(card);
    } catch (e) {
      setError(e instanceof GuestCallError ? e.message : BROKE);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="pg-panel" data-testid="own-words">
      <p className="pg-label">What you suggested</p>
      <TypedText text={text} />
      <p className="pg-fn">{who} can see it until you delete it, or until {GUEST_WORDS_KEEP_DAYS} days after the plan&apos;s date.</p>
      <div className="pg-center"><button type="button" className="pg-btn pg-btn--sm pg-btn--tinted" disabled={busy} onClick={() => void remove()}>Delete my suggestion</button></div>
      {error ? <p className="pg-error" role="alert">{error}</p> : null}
    </div>
  );
}

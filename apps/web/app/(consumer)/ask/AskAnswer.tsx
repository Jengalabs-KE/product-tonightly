"use client";
// Tilly's answer on the Ask page. The Ask is sent from the browser, because only the browser holds the
// sign-in: a signed-in person is asked for as themselves (their own daily limit, their saved diet and
// allergies), and a visitor by this browser's device number.
// If a sign-in ends while the page is open, sign-in opens and nothing more is asked. Back here without signing in,
// Tilly answers as for a visitor, and the page says on the answer that the saved allergies and diet were not used,
// with "Sign in again" beside it. It must never leave that out.
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, EmptyState, Notice, Text } from "@tonightly/ui-web";
import { FAILED, askTilly, type AskAnswer as Answer, type TillyResult } from "@/src/consumer/lib/ask";
import { API_URL } from "@/src/consumer/lib/config";
import { TillyLimitPanel } from "@/src/consumer/plus/Plus";
import { keepSignInEnded, signInEnded } from "@/src/consumer/session/ended";
import { deviceId as browserId, useSession } from "@/src/consumer/session/SessionProvider";
import { AskCard } from "./AskCard";
import { toCards } from "./model";

/** Tilly's words above the cards, and the cards (best first) that go with them. */
function shape(answer: Answer, now: Date) {
  switch (answer.kind) {
    case "options": {
      const cards = toCards(answer.options, now);
      return {
        // Cards that had no source are dropped; Tilly's intro would then count things the page does not show.
        words: cards.length || !answer.options.length ? answer.intro : "I couldn't find a source for any of these, so I'm not showing them.",
        cards,
        check: [],
        closest: false,
        notes: answer.notes,
        under: answer.goodToKnow ?? [],
        searched: answer.searched ?? null,
        leftOut: answer.leftOut ?? null,
      };
    }
    case "no_results":
      return { words: answer.message, cards: toCards(answer.closest, now), check: toCards(answer.toCheck ?? [], now), closest: true, notes: answer.notes, under: answer.goodToKnow ?? [], searched: answer.searched ?? null, leftOut: null };
    case "clarify":
      return { words: answer.question, cards: [], check: [], closest: false, notes: [], under: [], searched: null, leftOut: null };
    default:
      return { words: answer.message, cards: [], check: [], closest: false, notes: [], under: [], searched: null, leftOut: null };
  }
}

/** ui-web's TillyBubble with the avatar handed in. The page draws the avatar on the server: importing it
 * here puts its drawing in a file every page loads, and /plans/[id] has no room left for that. */
function Bubble({ avatar, children }: { avatar: ReactNode; children: ReactNode }) {
  return (
    <div className="tn-tb">
      {avatar}
      <div className="tn-grow">
        <div className="tn-bub"><div className="tn-bub-who">Tilly</div><span>{children}</span></div>
      </div>
    </div>
  );
}

export type AskWho = "visitor" | "guest" | "member";

/** What the page draws for a result. `null` is "still waiting". */
export function AskAnswerView({ result, now, who, ended = false, avatar, onSignIn }: { avatar?: ReactNode; ended?: boolean; result: TillyResult | null; now: Date; who: AskWho; onSignIn?: () => void }) {
  const view = result?.status === "answer" ? shape(result.answer, now) : null;
  const [pick, ...rest] = view?.cards ?? [];
  const check = view?.check ?? [];
  const needsUsed = result?.status === "answer" && result.answer.kind === "no_results" && !!result.answer.savedNeeds;
  // Today's asks are used: Tilly's line says so, the panel does not repeat it, and nothing is said about matches.
  const limited = result?.status === "answer" && result.answer.kind === "rate_limited";
  return (
    <>
      <div className="c-narrow" role="status" style={{ marginTop: "1rem" }}>
        {!result ? <Bubble avatar={avatar}>Looking for what fits…</Bubble> : null}
        {result && ended ? (
          <div data-testid="needs-not-used" style={{ marginBottom: "1rem" }}>
            <Notice tone="warning">
              <p style={{ margin: "0 0 0.75rem" }}>Your sign-in has ended. Your saved allergies and diet were not used here. Sign in again to use them.</p>
              <Button onClick={onSignIn}>Sign in again</Button>
            </Notice>
          </div>
        ) : null}
        {view ? <Bubble avatar={avatar}>{view.words}</Bubble> : null}
        {needsUsed ? <Link href="/me/privacy#consents" className="tn-btn" style={{ marginTop: "0.75rem", textDecoration: "none" }} data-testid="change-food-needs">Change your food needs</Link> : null}
        {result?.status === "failed" ? <Notice tone={result.saidNo ? "dusk" : "warning"}>{result.message}</Notice> : null}
        {result?.status === "failed" && result.saidNo ? <Link href="/me/privacy#consents" className="tn-btn" style={{ marginTop: "0.75rem", textDecoration: "none" }}>Privacy and consents</Link> : null}
      </div>
      {/* pb2b: Tilly says today's asks are used: what still works, and Plus offered here only. */}
      {limited ? (
        <div className="c-narrow" style={{ marginTop: "1rem" }}><TillyLimitPanel said member={who === "member" && !ended} guest={who === "guest" || ended} /></div>
      ) : null}
      {view?.notes.map((n) => <div key={n} style={{ marginTop: "0.75rem" }}><Notice tone="dusk">{n}</Notice></div>)}

      {check.length ? (
        <section aria-labelledby="check-h" style={{ marginTop: "1.5rem" }}>
          <Text variant="overline" color="accent" as="h2" id="check-h">Places to check</Text>
          <div className="c-grid" style={{ marginTop: "0.75rem" }}>
            {check.map((c) => <AskCard key={c.id} card={c} />)}
          </div>
        </section>
      ) : null}

      {pick ? (
        <section aria-labelledby="pick-h" style={{ marginTop: "1.5rem" }}>
          <Text variant="overline" color="accent" as="h2" id="pick-h">{view?.closest ? "Closest we have" : "Tilly's pick"}</Text>
          <div className="c-grid-2" style={{ marginTop: "0.75rem" }}>
            <AskCard card={pick} />
          </div>
        </section>
      ) : null}

      {rest.length ? (
        <section aria-labelledby="more-h" style={{ marginTop: "2rem" }}>
          <Text variant="title-3" as="h2" id="more-h">Also worth a look</Text>
          <div className="c-grid" style={{ marginTop: "0.75rem" }}>
            {rest.map((c) => <AskCard key={c.id} card={c} />)}
          </div>
        </section>
      ) : null}

      {/* Once per answer, whole, right under the list: 18 and over with a ride home, and an allergy. With no card the ride still stands. */}
      {view && view.under.length ? (
        <div className="c-narrow" style={{ marginTop: "1.5rem" }} data-testid="good-to-know">
          {view.under.map((l) => <Text key={l} variant="caption" color="muted" as="p">{l}</Text>)}
        </div>
      ) : null}

      {view && (view.searched || view.leftOut) ? (
        <div className="c-narrow" style={{ marginTop: "1.5rem" }}>
          {view.searched ? <Text variant="caption" color="muted" as="p">{view.searched}</Text> : null}
          {view.leftOut ? <Text variant="caption" color="muted" as="p">{view.leftOut}</Text> : null}
        </div>
      ) : null}

      {view && !limited && !pick && !check.length && !needsUsed ? <EmptyState kind="no-results" body="Try fewer words, another area, or explore by kind of place." /> : null}
    </>
  );
}

type Got = { key: string; result: TillyResult; now: Date; ended: boolean };

// The visitor's last answer, so coming back from a place page does not use up another of their asks.
// Never kept for a signed-in person: they may have changed their allergies in between. A chosen sign-out
// gives the browser a new device number, so an answer from before it is not shown after it.
const KEEP_MS = 5 * 60_000;
let visitorAnswer: { got: Got; device?: string } | null = null;
export function forgetVisitorAnswer() {
  visitorAnswer = null;
}

export function AskAnswer({ text, avatar }: { text: string; avatar?: ReactNode }) {
  const { state, getToken, signOut } = useSession();
  const router = useRouter();
  const [got, setGot] = useState<Got | null>(null);
  const wasSignedIn = useRef(false);
  const leaving = useRef(false);
  const { status } = state;
  const over = state.status === "signed-out" && !!state.over;
  const who: AskWho = state.status !== "signed-in" ? "visitor" : state.me.kind === "member" ? "member" : "guest";
  const userId = state.status === "signed-in" ? state.me.id : null;
  const key = `${userId ?? "visitor"}|${text}`;

  useEffect(() => {
    if (status === "loading" || leaving.current) return;
    // The sign-in ended while this page was open: sign-in is opening (SignInOver.tsx), and nobody would see an answer.
    if (over && wasSignedIn.current) return;
    const signedIn = status === "signed-in";
    if (signedIn) {
      wasSignedIn.current = true;
      forgetVisitorAnswer();
    }
    const stop = new AbortController();
    const send = (who: { token?: string; deviceId?: string }) =>
      askTilly(text, { baseUrl: API_URL, fetch: (input, init) => fetch(input, init), conversationId: crypto.randomUUID(), signal: stop.signal, ...who });
    /** `null` when the page has moved on (signed out, or someone else signed in): the next run asks. */
    const ask = async (): Promise<Got | null> => {
      const done = (result: TillyResult, ended = false): Got => ({ key, result, now: new Date(), ended });
      const deviceId = browserId();
      if (signedIn) {
        const token = await getToken();
        if (stop.signal.aborted || !token) return null;
        let result = await send({ token, deviceId });
        if (result.status === "signed_out" && !stop.signal.aborted) {
          // Refused: renew once and ask once more before saying the sign-in has ended.
          const renewed = await getToken(token);
          if (stop.signal.aborted || !renewed) return null;
          result = renewed === token ? { status: "failed", message: FAILED } : await send({ token: renewed, deviceId });
        }
        if (stop.signal.aborted) return null;
        if (result.status !== "signed_out") return done(result);
        return done(await send({ deviceId }), true);
      }
      const ended = wasSignedIn.current || signInEnded();
      const kept = visitorAnswer;
      if (kept?.got.key === key && kept.device === deviceId && Date.now() - kept.got.now.getTime() < KEEP_MS) return { ...kept.got, ended };
      const next = done(await send({ deviceId }), ended);
      if (next.result.status === "answer" && next.result.answer.kind !== "rate_limited") visitorAnswer = { got: next, device: deviceId };
      return next;
    };
    // The wait lets a run that is cancelled at once (React mounts twice in development) send nothing.
    void Promise.resolve().then(async () => {
      if (stop.signal.aborted) return;
      const next = await ask();
      if (next && !stop.signal.aborted) setGot(next);
    });
    return () => stop.abort();
  }, [status, over, key, text, getToken]);

  const signInAgain = async () => {
    leaving.current = true; // signing out below must not send one more Ask
    // Drop the ended session first: the sign-in page sends a browser that still holds one straight back.
    if (status === "signed-in") await signOut();
    // Not a chosen sign-out: if they come back without signing in, the answer must still say so.
    keepSignInEnded();
    router.push(`/sign-in?next=${encodeURIComponent(`/ask?q=${encodeURIComponent(text)}`)}`);
  };

  const shown = got?.key === key ? got : null;
  return <AskAnswerView result={shown?.result ?? null} now={shown?.now ?? new Date(0)} who={who} ended={shown?.ended} avatar={avatar} onSignIn={() => void signInAgain()} />;
}

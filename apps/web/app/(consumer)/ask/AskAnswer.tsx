"use client";
// Tilly's answer on the Ask page. The Ask is sent from the browser, because only the browser holds the
// sign-in: a signed-in person is asked for as themselves (their own daily limit, their saved diet and
// allergies), and a visitor by this browser's device number.
// If a sign-in has ended, the page says so and stops. It never asks again as a visitor by itself, because
// that answer would leave out the person's allergies without telling them.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Button, EmptyState, Notice, Text } from "@tonightly/ui-web";
import { askTilly, type AskAnswer as Answer, type TillyResult } from "@/src/consumer/lib/ask";
import { API_URL } from "@/src/consumer/lib/config";
import { TillyLimitPanel } from "@/src/consumer/plus/Plus";
import { deviceId, useSession } from "@/src/consumer/session/SessionProvider";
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
        closest: false,
        notes: answer.notes,
        searched: answer.searched ?? null,
        leftOut: answer.leftOut ?? null,
      };
    }
    case "no_results":
      return { words: answer.message, cards: toCards(answer.closest, now), closest: true, notes: answer.notes, searched: answer.searched ?? null, leftOut: null };
    case "clarify":
      return { words: answer.question, cards: [], closest: false, notes: [], searched: null, leftOut: null };
    default:
      return { words: answer.message, cards: [], closest: false, notes: [], searched: null, leftOut: null };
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
export function AskAnswerView({ result, now, who, avatar, onSignIn }: { avatar?: ReactNode; result: TillyResult | null; now: Date; who: AskWho; onSignIn?: () => void }) {
  const view = result?.status === "answer" ? shape(result.answer, now) : null;
  const [pick, ...rest] = view?.cards ?? [];
  return (
    <>
      <div className="c-narrow" role="status" style={{ marginTop: "1rem" }}>
        {!result ? <Bubble avatar={avatar}>Looking for what fits…</Bubble> : null}
        {view ? <Bubble avatar={avatar}>{view.words}</Bubble> : null}
        {result?.status === "failed" ? <Notice tone="warning">{result.message}</Notice> : null}
        {result?.status === "signed_out" ? <Notice tone="warning">Your sign-in has ended, so Tilly can&apos;t use your saved needs. Sign in again to ask.</Notice> : null}
      </div>
      {result?.status === "signed_out" ? <div className="c-narrow" style={{ marginTop: "1rem" }}><Button onClick={onSignIn}>Sign in again</Button></div> : null}
      {/* pb2b: Tilly says today's asks are used: the limit, and Plus offered here only. */}
      {result?.status === "answer" && result.answer.kind === "rate_limited" ? (
        <div className="c-narrow" style={{ marginTop: "1rem" }}><TillyLimitPanel member={who === "member"} guest={who === "guest"} /></div>
      ) : null}
      {view?.notes.map((n) => <div key={n} style={{ marginTop: "0.75rem" }}><Notice tone="dusk">{n}</Notice></div>)}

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

      {view && (view.searched || view.leftOut) ? (
        <div className="c-narrow" style={{ marginTop: "1.5rem" }}>
          {view.searched ? <Text variant="caption" color="muted" as="p">{view.searched}</Text> : null}
          {view.leftOut ? <Text variant="caption" color="muted" as="p">{view.leftOut}</Text> : null}
        </div>
      ) : null}

      {view && !pick ? <EmptyState kind="no-results" body="Try fewer words, another area, or explore by kind of place." /> : null}
    </>
  );
}

type Got = { key: string; result: TillyResult; now: Date };

// The visitor's last answer, so coming back from a place page does not use up another of their asks.
// Never kept for a signed-in person: they may have changed their allergies in between.
const KEEP_MS = 5 * 60_000;
let visitorAnswer: Got | null = null;
export function forgetVisitorAnswer() {
  visitorAnswer = null;
}

export function AskAnswer({ text, avatar }: { text: string; avatar?: ReactNode }) {
  const { state, getToken, signOut } = useSession();
  const router = useRouter();
  const [got, setGot] = useState<Got | null>(null);
  const wasSignedIn = useRef(false);
  const { status } = state;
  const who: AskWho = state.status !== "signed-in" ? "visitor" : state.me.kind === "member" ? "member" : "guest";
  const userId = state.status === "signed-in" ? state.me.id : null;
  const key = `${userId ?? "visitor"}|${text}`;

  useEffect(() => {
    if (status === "loading") return;
    const signedIn = status === "signed-in";
    if (signedIn) wasSignedIn.current = true;
    const stop = new AbortController();
    const ask = async (): Promise<Got> => {
      const done = (result: TillyResult): Got => ({ key, result, now: new Date() });
      if (!signedIn && wasSignedIn.current) return done({ status: "signed_out" });
      if (!signedIn && visitorAnswer?.key === key && Date.now() - visitorAnswer.now.getTime() < KEEP_MS) return visitorAnswer;
      const token = signedIn ? await getToken() : null;
      if (signedIn && !token) return done({ status: "signed_out" });
      if (stop.signal.aborted) return done({ status: "signed_out" }); // not shown: the page has moved on
      const id = deviceId();
      const next = done(await askTilly(text, { baseUrl: API_URL, fetch: (input, init) => fetch(input, init), conversationId: crypto.randomUUID(), token, deviceId: id, signal: stop.signal }));
      if (!signedIn && next.result.status === "answer" && next.result.answer.kind !== "rate_limited") visitorAnswer = next;
      return next;
    };
    // The wait lets a run that is cancelled at once (React mounts twice in development) send nothing.
    void Promise.resolve().then(async () => {
      if (stop.signal.aborted) return;
      const next = await ask();
      if (!stop.signal.aborted) setGot(next);
    });
    return () => stop.abort();
  }, [status, key, text, getToken]);

  const signInAgain = async () => {
    // Drop the ended session first: the sign-in page sends a browser that still holds one straight back.
    if (status === "signed-in") await signOut();
    router.push(`/sign-in?next=${encodeURIComponent(`/ask?q=${encodeURIComponent(text)}`)}`);
  };

  const shown = got?.key === key ? got : null;
  return <AskAnswerView result={shown?.result ?? null} now={shown?.now ?? new Date(0)} who={who} avatar={avatar} onSignIn={() => void signInAgain()} />;
}

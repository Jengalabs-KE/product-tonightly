// Ask results (screen 9, flow F-2). Tilly answers; this page only asks her and draws her cards (pex43).
// It runs no search of its own. The words go to Tilly's call (`POST /ask`, see lib/ask.ts), and the cards
// of her answer are drawn with their sources. Whether a model, the rules or the live web read the Ask is
// the API's decision, inside its caps; this page never calls a model.
import type { Metadata } from "next";
import { headers } from "next/headers";
import { randomUUID } from "node:crypto";
import { EmptyState, Notice, Text, TillyBubble } from "@tonightly/ui-web";
import { AskForm } from "@/src/consumer/components/AskForm";
import { askTilly, type AskAnswer } from "@/src/consumer/lib/ask";
import { API_URL_SERVER } from "@/src/consumer/lib/config";
import { ReportProblem } from "@/src/consumer/components/PlaceActions";
import { AskCard } from "./AskCard";
import { TillyLimitPanel } from "@/src/consumer/plus/Plus";
import { toCards } from "./model";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Ask Tilly", robots: { index: false, follow: true } };

type SP = Record<string, string | string[] | undefined>;

/** Tilly's words above the cards, and the cards (best first) that go with them. */
function shape(answer: AskAnswer, now: Date) {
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

export default async function AskPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const text = (typeof sp.q === "string" ? sp.q : "").trim().slice(0, 200);
  if (text.length < 2) {
    return (
      <div className="c-wrap c-narrow c-stack" style={{ paddingTop: "1.5rem" }}>
        <Text variant="title-1" as="h1">Ask Tilly</Text>
        <AskForm large id="ask-page" placeholder={'"rooftop for 6 tonight"'} />
      </div>
    );
  }

  const now = new Date();
  const result = await askTilly(text, {
    baseUrl: API_URL_SERVER,
    fetch: (input, init) => fetch(input, init),
    conversationId: randomUUID(),
    forwardedFor: (await headers()).get("x-forwarded-for"),
  });
  const view = result.status === "answer" ? shape(result.answer, now) : null;
  const [pick, ...rest] = view?.cards ?? [];

  return (
    <div className="c-wrap" style={{ paddingTop: "1.5rem" }}>
      <h1 className="tn-sr">Tilly&apos;s answer: {text}</h1>
      <div className="c-narrow c-stack">
        <AskForm id="ask-again" defaultValue={text} />
        {view ? <TillyBubble><span>{view.words}</span></TillyBubble> : null}
      </div>
      {result.status === "failed" ? <div style={{ marginTop: "1rem" }}><Notice tone="warning">{result.message}</Notice></div> : null}
      {/* pb2b: Tilly says today's asks are used: the limit, and Plus offered here only. */}
      {result.status === "answer" && result.answer.kind === "rate_limited" ? <div className="c-narrow" style={{ marginTop: "1rem" }}><TillyLimitPanel /></div> : null}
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

      <div className="c-narrow" style={{ marginTop: "2rem" }}>
        <Text variant="label" as="p">Wrong or missing?</Text>
        <ReportProblem name="these results" />
      </div>
    </div>
  );
}

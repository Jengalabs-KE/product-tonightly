// Ask results (screen 9, flow F-2). Tilly answers; this page only asks her and draws her cards (pex43).
// It runs no search of its own. The words go to Tilly's call (`POST /ask`, see lib/ask.ts) from the
// browser, as the person who is signed in (AskAnswer.tsx), and the cards of her answer are drawn with
// their sources. Whether a model, the rules or the live web read the Ask is the API's decision, inside
// its caps; this page never calls a model.
import type { Metadata } from "next";
import { Notice, Text, TillyAvatar } from "@tonightly/ui-web";
import { AskForm } from "@/src/consumer/components/AskForm";
import { ReportProblem } from "@/src/consumer/components/PlaceActions";
import { AskAnswer } from "./AskAnswer";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Ask Tilly", robots: { index: false, follow: true } };

type SP = Record<string, string | string[] | undefined>;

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

  return (
    <div className="c-wrap" style={{ paddingTop: "1.5rem" }}>
      <h1 className="tn-sr">Tilly&apos;s answer: {text}</h1>
      <div className="c-narrow">
        <AskForm id="ask-again" defaultValue={text} />
        <noscript><Notice tone="warning">Tilly needs JavaScript to answer. Turn it on and try again.</Notice></noscript>
      </div>
      <AskAnswer key={text} text={text} avatar={<TillyAvatar size={32} label={null} />} />

      <div className="c-narrow" style={{ marginTop: "2rem" }}>
        <Text variant="label" as="p">Wrong or missing?</Text>
        <ReportProblem name="these results" />
      </div>
    </div>
  );
}

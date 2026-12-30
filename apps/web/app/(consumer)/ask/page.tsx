// Ask results (screen 9, flow F-2). Tilly answers; this page only asks her and draws her cards (pex43).
// The question waits in the browser (AskHeld.tsx) until the person has said yes to Tilly (AskAnswer.tsx).
// It runs no search of its own. The words go to Tilly's call (`POST /ask`, see lib/ask.ts) from the
// browser, as the person who is signed in (AskAnswer.tsx), and the cards of her answer are drawn with
// their sources. Whether a model, the rules or the live web read the Ask is the API's decision, inside
// its caps; this page never calls a model.
import type { Metadata } from "next";
import { Text, TillyAvatar } from "@tonightly/ui-web";
import { AskForm } from "@/src/consumer/components/AskForm";
import { ReportProblem } from "@/src/consumer/components/PlaceActions";
import { ASK_EXAMPLES } from "@/src/consumer/lib/ask";
import { AskHeld } from "./AskHeld";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Ask Tilly", robots: { index: false, follow: true } };

type SP = Record<string, string | string[] | undefined>;

export default async function AskPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  // Our own pages bring no words here: `h` is the number of a question held in the tab, `eg` that of an example.
  const example = typeof sp.eg === "string" ? ASK_EXAMPLES[Number(sp.eg)] : undefined;
  const linked = (typeof sp.q === "string" ? sp.q : example ?? "").trim().slice(0, 200);
  const empty = (
    <div className="c-wrap c-narrow c-stack" style={{ paddingTop: "1.5rem" }}>
      <Text variant="title-1" as="h1">Ask Tilly</Text>
      <AskForm large id="ask-page" placeholder={'"rooftop for 6 tonight"'} />
    </div>
  );
  if (linked.length < 2 && !sp.h) return empty;

  return (
    <AskHeld
      linked={linked}
      empty={empty}
      avatar={<TillyAvatar size={32} label={null} />}
      after={
        <div className="c-narrow" style={{ marginTop: "2rem" }}>
          <Text variant="label" as="p">Wrong or missing?</Text>
          <ReportProblem name="these results" />
        </div>
      }
    />
  );
}

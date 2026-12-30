// Ask results (screen 9, flow F-2). Tilly answers; this page only asks her and draws her cards (pex43).
// The question waits in the browser (AskHeld.tsx) until the person has said yes to Tilly (AskAnswer.tsx).
// It runs no search of its own. The words go to Tilly's call (`POST /ask`, see lib/ask.ts) from the
// browser, as the person who is signed in (AskAnswer.tsx), and the cards of her answer are drawn with
// their sources. Whether a model, the rules or the live web read the Ask is the API's decision, inside
// its caps; this page never calls a model.
import type { Metadata } from "next";
import { Icon, Text } from "@tonightly/ui-web";
import { AskForm } from "@/src/consumer/components/AskForm";
import { ChipLink } from "@/src/consumer/components/links";
import { ReportProblem } from "@/src/consumer/components/PlaceActions";
import { launchAreas } from "@/src/consumer/lib/areas";
import { ASK_EXAMPLES } from "@/src/consumer/lib/ask";
import { AskHeld } from "./AskHeld";
import "./ask.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Ask Tilly", robots: { index: false, follow: true } };

type SP = Record<string, string | string[] | undefined>;

export default async function AskPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  // Our own pages bring no words here: `h` is the number of a question held in the tab, `eg` that of an example.
  const example = typeof sp.eg === "string" ? ASK_EXAMPLES[Number(sp.eg)] : undefined;
  const linked = ([sp.q].flat()[0] ?? example ?? "").trim().slice(0, 200);
  // Links with the number of an example, as Today has them: no question stands in an address.
  const examples = (
    <div className="c-ask-eg" role="group" aria-label="Questions to try" style={{ marginTop: "0.75rem" }}>
      {ASK_EXAMPLES.slice(0, 4).map((e, i) => <ChipLink key={e} href={`/ask?eg=${i}`} prefetch={false}>{e}</ChipLink>)}
    </div>
  );
  const empty = (
    <div className="c-wrap c-narrow c-ask" style={{ paddingTop: "1.5rem" }}>
      <Text variant="title-1" as="h1">Ask Tilly</Text>
      <div style={{ marginTop: "1rem" }}><AskForm large id="ask-page" placeholder="Rooftop for 6 tonight" /></div>
      <Text variant="body" color="text-2" as="p" style={{ marginTop: "0.75rem" }}>Food, events, days out. I say how sure I am.</Text>
      {examples}
    </div>
  );
  if (linked.length < 2 && !sp.h) return empty;

  return (
    <AskHeld
      linked={linked}
      empty={empty}
      avatar={<span className="c-tilly-mark" aria-hidden="true"><Icon name="sparkle" weight="fill" size={16} /></span>}
      examples={<div className="c-narrow">{examples}</div>}
      areas={launchAreas().map((a) => a.name)}
      after={
        <div className="c-narrow" style={{ marginTop: "2rem" }}>
          <Text variant="label" as="p">Wrong or missing?</Text>
          <ReportProblem name="these results" />
        </div>
      }
    />
  );
}

// Home: the Ask bar, time chips (plan/17 T24), events tonight, collections, and your live plans (docs/product/11 screen 8, F-2).
import type { Metadata } from "next";
import { Illustration, Mark } from "@tonightly/ui-web";
import { AskForm } from "@/src/consumer/components/AskForm";
import { ChipLink } from "@/src/consumer/components/links";
import { Section } from "@/src/consumer/components/Section";
import { TodayError, TodayRows } from "@/src/consumer/components/TodayRows";
import { MyPlansStrip } from "@/src/consumer/plan/MyPlansStrip";
import { homeTiles } from "@/src/consumer/lib/collections";
import { ASK_EXAMPLES } from "@/src/consumer/lib/ask";
import { DEFAULT_CITY } from "@/src/consumer/lib/config";
import { dayLabel } from "@/src/consumer/lib/format";
import { orUnavailable, serverApi } from "@/src/consumer/lib/server-api";
import Link from "next/link";
import { TODAY_CHIP_KEYS } from "@tonightly/contracts";

// Rendered per visit so "tonight" and the date are never yesterday's; the listings are
// read each time. Only the areas and the collections' titles are kept for a few minutes: they name no listing.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "Plansy: plans with your people" },
  description: "Events tonight, places worth going and a plan your crew agrees on. Ask for anything, vote together, go.",
  alternates: { canonical: "/" },
};

type Search = Promise<{ chip?: string; area?: string }>;

export default async function HomePage({ searchParams }: { searchParams?: Search } = {}) {
  const now = new Date();
  const sp = (await searchParams) ?? {};
  const kept = serverApi(300);
  const chip = (TODAY_CHIP_KEYS as readonly string[]).includes(sp.chip ?? "") ? (sp.chip as (typeof TODAY_CHIP_KEYS)[number]) : undefined;
  const areaId = /^[0-9a-f-]{36}$/i.test(sp.area ?? "") ? sp.area : undefined;
  // One call: the rows, their order and every card's match come from the one suggestion engine.
  const [today, areas, tiles] = await Promise.all([
    orUnavailable(serverApi().call("getToday", { query: { city: "nairobi", ...(chip ? { chip } : {}), ...(areaId ? { areaId } : {}) } }), null),
    orUnavailable(kept.call("listAreas", { query: { city: "nairobi" } }), { areas: [] }),
    homeTiles(kept),
  ]);

  return (
    <>
      <section className="c-hero" aria-labelledby="hero-h">
        <span className="c-hero-moon" aria-hidden><Mark size={360} dark label={null} /></span>
        <div className="c-wrap c-hero-in">
          <p className="c-hero-over" style={{ margin: 0 }}>{dayLabel(now)} · {DEFAULT_CITY.name}</p>
          <h1 id="hero-h">What&apos;s on tonight?</h1>
          <p className="c-hero-sub" style={{ marginBottom: 0 }}>Places and events across Nairobi. Decide with your crew, no app needed.</p>
          <AskForm large id="hero-ask" placeholder={'Try "dinner in Karen"'} />
          <nav className="c-hero-chips" aria-label="Try asking">
            {/* The example's number, not its words: a question never stands in an address. */}
            {ASK_EXAMPLES.map((q, i) => (
              <ChipLink key={q} href={`/ask?eg=${i}`} size="sm" prefetch={false}>{q}</ChipLink>
            ))}
          </nav>
        </div>
      </section>

      <div className="c-wrap">
        <MyPlansStrip />

        {areas.value.areas.length ? (
          <nav className="c-hero-chips" aria-label="Area" style={{ marginTop: "1.5rem" }}>
            <ChipLink href={`/?chip=${today.value?.chip ?? ""}`} selected={!areaId} size="sm" prefetch={false}>All Nairobi</ChipLink>
            {areas.value.areas.slice(0, 12).map((a) => (
              <ChipLink key={a.id} href={`/?chip=${today.value?.chip ?? ""}&area=${a.id}`} selected={a.id === areaId} size="sm" prefetch={false}>{a.name}</ChipLink>
            ))}
          </nav>
        ) : null}

        {today.value ? <TodayRows data={today.value} now={now} areaId={areaId} areaName={areas.value.areas.find((a) => a.id === areaId)?.name} /> : <TodayError />}

        {tiles.length ? (
          <Section id="collections" title="Collections for every occasion">
            <div className="c-collections">
              {tiles.map((c) => (
                <Link key={c.key} href={c.href} className="c-collection" prefetch={false}>
                  <Illustration kind={c.art} variant={c.variant} />
                  <span className="c-collection-label">{c.title}</span>
                </Link>
              ))}
            </div>
          </Section>
        ) : null}
      </div>
    </>
  );
}

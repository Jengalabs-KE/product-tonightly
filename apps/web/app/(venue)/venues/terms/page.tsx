import type { Metadata } from "next";
import { Text } from "@tonightly/ui-web";
import { TermsTopBar } from "../../_components/TermsTopBar";
import { VENUE_TERMS_VERSION } from "../../_lib/config";
import { FULL_TERMS, FULL_TERMS_INTRO } from "../../_lib/terms-full";

export const metadata: Metadata = { title: "Venue terms" };

/** The full venue terms the claim screen links to (VT-1). */
export default function TermsPage() {
  return (
    <div className="v-page">
      <TermsTopBar />
      <main className="v-narrow v-terms" id="main">
        <Text variant="overline" color="accent" as="p">Version {VENUE_TERMS_VERSION}</Text>
        <Text variant="display" as="h1">Tonightly venue terms</Text>
        {FULL_TERMS_INTRO.map((p) => <Text key={p} variant="body" color="text-2" as="p">{p}</Text>)}
        {FULL_TERMS.map((s) => (
          <section key={s.title} className="v-stack-sm">
            <Text variant="title-3" as="h2">{s.title}</Text>
            <ul className="v-terms-list">{s.items.map((i) => <li key={i} className="tn-t-body">{i}</li>)}</ul>
          </section>
        ))}
      </main>
    </div>
  );
}

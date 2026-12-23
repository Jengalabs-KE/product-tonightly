// Privacy at a glance: public, before anyone gives a phone number (Kenya Data Protection Act 2019,
// informing at the point of collection). A plain summary of the draft notice in docs/legal/01; the
// full notice with company and contact details replaces it after legal review.
import type { Metadata } from "next";
import Link from "next/link";
import { Notice, Text } from "@tonightly/ui-web";

export const metadata: Metadata = {
  title: "Privacy at a glance",
  description: "What Plansy collects on the web, why, who sees it, how long we keep it, and your rights under the Kenya Data Protection Act.",
  alternates: { canonical: "/privacy" },
};

const COLLECT: Array<[string, string]> = [
  ["Your phone number and first name", "To sign you in with a code and to show your crew who you are. Nobody else sees your number."],
  ["What you do in plans", "Pitches, votes, time answers and plan chat, to run the plan. You see the vote totals once you've voted, and everyone in the plan sees them once it is decided. In a small plan, the totals can show how each person voted."],
  ["What you type from a plan link, with no account", "One short suggestion, if you choose to write one. Only the person who decides the plan sees it, with your first name or “Guest”. We delete it 30 days after the plan's date, or when you delete it. If it is reported, our safety desk keeps a copy for 3 years."],
  ["Your private plan answers", "Budget and “not tonight” items, to find a place that fits everyone. Only you see them; we keep them 30 days after the plan."],
  ["Saves and settings", "Places and events you save, your theme and privacy choices."],
  ["Device and security data", "A random ID for this browser, the type of device and the address you connect from, to stop abuse and keep sign-in safe."],
];

export default function PrivacyAtAGlance() {
  return (
    <div className="c-wrap c-narrow c-stack" style={{ paddingTop: "1.5rem", maxWidth: 720 }}>
      <Text variant="title-1" as="h1">Privacy at a glance</Text>
      <Text variant="body-lg" color="text-2" as="p">What we collect when you use Plansy on the web, why, and how you stay in control.</Text>
      <ul className="c-stack" style={{ margin: 0, paddingLeft: "1.25rem", gap: "0.375rem" }}>
        <li>We never sell your data.</li>
        <li>We ask before we use anything sensitive (location, allergies, diet, faith), at the moment you need it. You can say no and still use Plansy.</li>
        <li>Your budget, no-gos and allergies are never shown to friends or venues.</li>
        <li>Nothing is booked or paid without your tap. Plansy never holds your money.</li>
      </ul>
      <section aria-labelledby="collect-h" className="c-panel-flat">
        <Text variant="title-3" as="h2" id="collect-h">What we collect and why</Text>
        <dl className="c-stack" style={{ margin: "0.75rem 0 0", gap: "0.75rem" }}>
          {COLLECT.map(([what, why]) => (
            <div key={what}>
              <dt><Text variant="label" as="span">{what}</Text></dt>
              <dd style={{ margin: 0 }}><Text variant="body" color="text-2" as="span">{why}</Text></dd>
            </div>
          ))}
        </dl>
        <Text variant="caption" color="muted" as="p" style={{ marginTop: "0.75rem" }}>Map tiles come from OpenFreeMap, which sees your connection address when the map loads. Place data comes from public sources and data we buy: business facts and, where allowed, review text, never reviewers' names, photos or profiles.</Text>
      </section>
      <section aria-labelledby="rights-h" className="c-panel-flat">
        <Text variant="title-3" as="h2" id="rights-h">Your rights</Text>
        <ul className="c-stack" style={{ margin: "0.75rem 0 0", paddingLeft: "1.25rem", gap: "0.375rem" }}>
          <li>See what we hold about you, and get a copy.</li>
          <li>Correct anything that&apos;s wrong.</li>
          <li>Delete your account. We remove it within 14 days.</li>
          <li>Withdraw any consent at any time, one switch at a time, in <Link href="/me/privacy">your privacy settings</Link>.</li>
          <li>Complain to the Office of the Data Protection Commissioner (ODPC).</li>
        </ul>
      </section>
      <Notice tone="dusk">This is a summary of our privacy notice. The full notice, with our company and contact details and how to make a request, is published here before the public launch.</Notice>
    </div>
  );
}

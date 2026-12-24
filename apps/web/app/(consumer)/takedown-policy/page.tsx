// The words of docs/legal/05-takedown-policy.md, unchanged, with the [bracketed] gaps left as they are. Only the part
// that document shows to users. page.test.tsx fails when this page and the document differ.
import type { Metadata } from "next";
import { LegalPage, List, P, Section } from "../_lib/legal";

export const metadata: Metadata = {
  title: "Takedown and correction policy",
  description: "How to ask Plansy to remove or correct something.",
  alternates: { canonical: "/takedown-policy" },
};

/** The text is not approved by an advocate. Set to false only when the document has no open marks left. */
const DRAFT = true;

const CELL = { textAlign: "left", verticalAlign: "top", padding: "0.5rem 0.75rem 0.5rem 0", borderBottom: "1px solid var(--tn-color-border, currentColor)" } as const;

export default function TakedownPolicy() {
  return (
    <LegalPage title="Plansy takedown and correction policy" draft={DRAFT}>
      <P><strong>Version:</strong> [TD-1].</P>
      <P>Plansy lists places and events from many sources and shows where each fact came from. If something about you, your venue, your event or your work is wrong or should not be here, tell us. <strong>We act within 24 hours.</strong></P>
      <Section title="Who can use this">
        <List>
          <li><strong>Venues and organisers:</strong> wrong details, a cancelled event, or a listing you want removed.</li>
          <li><strong>Creators and rights holders:</strong> your photo, poster, video or text used without permission.</li>
          <li><strong>Anyone:</strong> your personal data (name, face, phone number) in a listing or a review.</li>
          <li><strong>Platforms and data owners:</strong> content you say we should not hold.</li>
          <li><strong>Users:</strong> reviews or posts that break the law (defamation, privacy).</li>
        </List>
      </Section>
      <Section title="How to send a notice">
        <List>
          <li>On any listing: tap <strong>Remove or correct this</strong>.</li>
          <li>Email: <strong><a href="mailto:support@nucleus.business">support@nucleus.business</a></strong> (write &quot;Takedown&quot; in the subject).</li>
          <li>WhatsApp: <strong>[number]</strong> (say &quot;Takedown&quot;).</li>
          <li>Post: [address].</li>
        </List>
        <P>Please include: the link or name of the listing; what is wrong or what you want removed; why (for example, &quot;I own this photo&quot;, &quot;this is my personal number&quot;, &quot;the event is cancelled&quot;); your name and how to reach you; and for a legal claim, that the information is true to your knowledge.</P>
      </Section>
      <Section title="What we do">
        <table className="tn-t-body" style={{ borderCollapse: "collapse", width: "100%" }}>
          <thead><tr><th scope="col" style={CELL}>Step</th><th scope="col" style={CELL}>When</th></tr></thead>
          <tbody>
            <tr><td style={CELL}>We confirm we got your notice</td><td style={CELL}>At once (automatic), with a reference number</td></tr>
            <tr><td style={CELL}><strong>We remove or correct the item</strong>, or hide it while we check</td><td style={CELL}><strong>Within 24 hours</strong></td></tr>
            <tr><td style={CELL}>We tell you what we did, and offer a free claimed page if you run the venue or event</td><td style={CELL}>Within 24 hours</td></tr>
            <tr><td style={CELL}>If we need more from you, or think the item should stay (for example, a true review), we explain why</td><td style={CELL}>Within 3 working days</td></tr>
            <tr><td style={CELL}>Legal notices go to our founder and advocate</td><td style={CELL}>The same day</td></tr>
          </tbody>
        </table>
      </Section>
      <Section title="Never read my page again (source opt-out)">
        <P>If you run a website or a public business page and want us to stop reading it, say so. We add it to our opt-out list. Every collection tool checks that list before it reads or publishes anything. It is permanent unless you ask us to start again.</P>
      </Section>
      <Section title="Data from third-party vendors">
        <P>Some ratings and short review excerpts on Plansy come from a third-party data vendor. If you are a reviewer, a venue or the platform the data came from, you can ask us to remove an item or all data from that source. We can remove one item, or every item from one source, within 24 hours.</P>
      </Section>
      <Section title="Reviews written by Plansy users">
        <P>We do not remove a review just because it is negative. We remove or hide reviews that break the law or our community rules. The author is told and can appeal once.</P>
      </Section>
      <Section title="Records">
        <P>We keep a record of every notice and what we did for 7 years, to show we acted.</P>
      </Section>
      <Section title="Misuse">
        <P>Sending false notices to remove true information about competitors breaks our terms. We may ignore repeat false notices.</P>
      </Section>
    </LegalPage>
  );
}

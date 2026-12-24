// The terms of use everyone accepts at sign-up: the words of docs/legal/02-terms-of-use.md, unchanged, with the
// [bracketed] gaps left as they are. page.test.tsx fails when this page and the document differ.
// The landing site links show only where its address is set, so no link here points at a page that is not there.
import type { Metadata } from "next";
import Link from "next/link";
import { Notice, Text } from "@tonightly/ui-web";
import { landingPage } from "@/src/legal-links";
import { TERMS_VERSION } from "@/src/consumer/session/onboarding";

export const metadata: Metadata = {
  title: "Terms of use",
  description: "The agreement between you and Nucleus Cloud Limited for using the Plansy apps and website.",
  alternates: { canonical: "/terms" },
};

/** The text is not approved by an advocate. Set to false only when the document has no open marks left. */
const DRAFT = true;

const sitePage = (path: string) => {
  const href = landingPage(`${path}/`);
  return href ? <a href={href}>{path}</a> : path;
};

// Paper has no dark theme and needs no menus.
const PRINT = `@media print{
.c-top,.c-tabs,.c-foot,.c-skip{display:none !important}
body,.tn-root,.c-page{background:#fff !important}
.c-page,.c-main{min-height:0 !important;padding:0 !important;margin:0 !important}
.c-terms,.c-terms *{color:#000 !important;background:transparent !important}
.c-terms h2{break-after:avoid}
.c-terms li,.c-terms p{break-inside:avoid}
}`;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="c-stack">
      <Text variant="title-3" as="h2">{title}</Text>
      {children}
    </section>
  );
}

function P({ children }: { children: React.ReactNode }) {
  return <Text variant="body" as="p">{children}</Text>;
}

function List({ children }: { children: React.ReactNode }) {
  return <ul className="c-stack tn-t-body" style={{ margin: 0, paddingLeft: "1.25rem", gap: "0.375rem" }}>{children}</ul>;
}

export default function TermsOfUse() {
  return (
    <div className="c-wrap c-narrow c-stack c-terms" style={{ paddingTop: "1.5rem", maxWidth: 720, overflowWrap: "anywhere" }}>
      <style dangerouslySetInnerHTML={{ __html: PRINT }} />
      {DRAFT ? <Notice tone="warning"><strong>Draft.</strong> A lawyer has not approved this text yet. Parts in [square brackets] are not filled in.</Notice> : null}
      <article className="c-stack">
        <Text variant="title-1" as="h1">Plansy terms of use</Text>
        <P><strong>Last updated:</strong> [date]. <strong>Version:</strong> [{TERMS_VERSION}].</P>
        <P>These terms are the agreement between you and <strong>Nucleus Cloud Limited</strong>, a private limited company registered in Kenya (company number PVT-AJUX26XK), trading as Jenga Labs (&quot;Plansy&quot;, &quot;we&quot;) for using the Plansy apps and website. Please read them. If you do not agree, do not use Plansy.</P>
        <P>Your privacy is covered by our <strong>privacy notice</strong> <Link href="/privacy" aria-label="Privacy notice">[link]</Link>. Agreeing to these terms does <strong>not</strong> mean you agree to share your location, contacts or anything else; we ask for each of those separately.</P>

        <Section title="1. Who can use Plansy">
          <List>
            <li>You must be <strong>13 or over</strong>. If you are under 18, you need a parent&apos;s or guardian&apos;s permission.</li>
            <li>One account per person. Keep your phone and sign-in codes to yourself. You are responsible for what happens on your account.</li>
            <li>You can browse and join a plan from a link as a guest; some features need an account.</li>
          </List>
        </Section>

        <Section title="2. What Plansy does">
          <P>Plansy helps groups decide what to do: it lists places and events, lets friends suggest and vote, and Tilly, our AI helper, suggests options, requests bookings, sends reminders and helps split the bill.</P>
          <P><strong>What Plansy is not:</strong></P>
          <List>
            <li>We are <strong>not the venue, organiser, ticket seller or ride company.</strong> Your deal for food, drinks, tickets or rides is with them. Their terms, prices, door rules and refund rules apply.</li>
            <li>We do <strong>not hold your money.</strong> Payments go straight to the venue, the host or a licensed payment partner.</li>
            <li>Listings come from venues, promoters, public pages, open data and data we buy. We check them and show when we last did, but <strong>we cannot promise every detail is right.</strong> Check important details (allergens, age limits, prices, times) with the venue before you go.</li>
          </List>
        </Section>

        <Section title="3. Tilly and bookings">
          <List>
            <li>Tilly&apos;s suggestions are suggestions. You decide.</li>
            <li><strong>Tilly never sends, changes or cancels a booking, and never starts a payment, without your tap.</strong> The screen shows exactly what will be sent before you tap.</li>
            <li>A booking request is not a booking until the venue confirms. We show &quot;Requested&quot;, &quot;Confirmed&quot; or &quot;Declined&quot;.</li>
            <li>If you book, turn up or cancel in time. Venues may set their own no-show or deposit rules; we show them before you tap.</li>
            <li>Tilly can make mistakes. If something looks wrong, tell us with &quot;Report a problem&quot;.</li>
          </List>
        </Section>

        <Section title="4. Allergies and diet">
          <P>Allergen and diet information comes <strong>from the venue only</strong>. Tilly may say a dish &quot;may contain&quot; an allergen, but never says a dish is safe. <strong>Always tell the venue about allergies when you order.</strong> Plansy is not responsible for what a venue serves.</P>
        </Section>

        <Section title="5. Money, splits and fees">
          <List>
            <li>The bill split is a calculator. Each person pays from their own M-Pesa or card. We are not party to payments between friends.</li>
            <li>Where you pay a venue through Plansy (deposits, from V1), the payment is made through [licensed payment partner] and needs your PIN or card confirmation. Fees and refund rules are shown before you pay.</li>
            <li>Some links to tickets, rides and stays earn us a fee. We say so next to the link. It never changes rankings.</li>
            <li>Venues can pay for promoted spots, which are always labelled &quot;Promoted&quot;. <strong>Paying Plansy never changes a venue&apos;s reviews, ratings or place in group votes.</strong></li>
          </List>
        </Section>

        <Section title="6. Your content">
          <List>
            <li>You own what you post (reviews, photos, voice notes, pitches).</li>
            <li>You give us a non-exclusive, worldwide, royalty-free licence to host, show, translate, adapt (for example, shorten for a card) and share your content inside Plansy and in links people share from it, for as long as it is on Plansy. If you delete it, we stop showing it within [48 hours], apart from copies others already shared outside the app.</li>
            <li>You promise your content is yours to post, is honest, and follows the <strong>community rules</strong> [link].</li>
            <li>We may remove content or limit accounts that break the rules. We tell you why and you can appeal once.</li>
          </List>
        </Section>

        <Section title="7. What you must not do">
          <List>
            <li>Break the law or our community rules.</li>
            <li>Post fake reviews, or reviews you were paid or rewarded for.</li>
            <li>Harass, threaten or dox anyone.</li>
            <li>Scrape, copy in bulk or resell Plansy data, or use bots on Plansy.</li>
            <li>Try to break into accounts or systems, or get around our limits.</li>
            <li>Use Plansy to send spam, including through plan links or WhatsApp.</li>
            <li>Pretend to be someone else, or to be a venue you do not run.</li>
            <li>Post, share or ask for anything that sexually abuses or exploits a child. We remove it, ban the account and report it to the authorities (our child safety standards, on the Plansy website at {sitePage("/child-safety")}).</li>
          </List>
        </Section>

        <Section title="8. Places, events and other people's content">
          <P>Listings link to the original ticket or venue page and say where they came from. Ratings from other services are labelled with their source. If you run a venue or an event and want a listing corrected or removed, use &quot;Remove or correct this&quot; or see our <strong>takedown policy</strong> [link].</P>
        </Section>

        <Section title="9. Safety features">
          <P>&quot;Share my plan&quot;, &quot;Home safe?&quot; and the emergency button help, but <strong>they are not an emergency service.</strong> In an emergency call <strong>999 or 112</strong>. Venues are responsible for checking ID at the door.</P>
        </Section>

        <Section title="10. Paid plans">
          <P>If you buy a paid plan, the price, what it includes and how to cancel are shown before you pay. After you pay we send you a copy of what you agreed to (a receipt and the version of these terms) in the app or by email. You can cancel any time; it runs to the end of the paid period. Refunds follow the law and the store&apos;s rules where you bought it.</P>
        </Section>

        <Section title="11. Changes and ending">
          <List>
            <li>We may change Plansy or these terms. For changes that matter, we tell you in the app at least [14] days before. If you keep using Plansy after that, the new terms apply. If you do not agree, you can delete your account.</li>
            <li>You can delete your account at any time: Settings → Privacy → Delete my account, or on the web at the Plansy website&apos;s {sitePage("/delete-account")} page. We complete it within 14 days (privacy notice, section 8).</li>
            <li>We may suspend or close an account that seriously or repeatedly breaks these terms, with notice where we can.</li>
          </List>
        </Section>

        <Section title="12. Our responsibility">
          <List>
            <li>We provide Plansy with reasonable skill and care. Nothing in these terms limits rights you have under the <strong>Consumer Protection Act 2012</strong> or other Kenyan law that cannot be limited.</li>
            <li>We are not responsible for what venues, organisers, ticket sellers, ride companies or other users do, or for losses we could not reasonably foresee.</li>
            <li>Where the law allows, our total liability to you is limited to the greater of KES [amount] or what you paid us in the last 12 months.</li>
          </List>
        </Section>

        <Section title="13. Disputes">
          <P>Tell us first: <a href="mailto:support@nucleus.business">support@nucleus.business</a>. We aim to reply within 5 working days. If we cannot fix it, Kenyan law applies and the courts of Kenya decide. You can also complain to the ODPC about privacy, or the Competition Authority of Kenya about consumer issues.</P>
        </Section>

        <Section title="14. Contact">
          <P>Nucleus Cloud Limited (trading as Jenga Labs), [address]. <a href="mailto:support@nucleus.business">support@nucleus.business</a>.</P>
        </Section>
      </article>
    </div>
  );
}

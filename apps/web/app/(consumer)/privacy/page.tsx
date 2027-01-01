// Privacy at a glance: public, before anyone gives a phone number (Kenya Data Protection Act 2019,
// informing at the point of collection). A plain summary of the app notice on the landing site
// (apps/site/src/pages/privacy/app.astro). When one changes, change the other: page.test.tsx compares them.
import type { Metadata } from "next";
import Link from "next/link";
import { Notice, Text } from "@tonightly/ui-web";
import { SUPPORT_EMAIL, landingPage } from "@/src/legal-links";

export const metadata: Metadata = {
  title: "Privacy at a glance",
  description: "What Plansy collects on the web, why, who sees it, how long we keep it, and your rights under the Kenya Data Protection Act.",
  alternates: { canonical: "/privacy" },
};

const COLLECT: Array<[string, string]> = [
  ["Your phone number", "To sign you in with a code. It is not on your profile. The company that sends the SMS gets it. If you paid a shared bill, the M-Pesa number you give shows to the plan until the bill is settled or dropped."],
  ["Your profile", "First name, and a photo, city, bio, favourite food and how you like to go out if you add them. Other people signed in to Plansy can open it, but not someone you block. If you hide yourself from search, only people in your plans and crews can."],
  ["What you do in plans", "Suggestions, votes, time answers and plan chat, to run the plan. You see the vote totals once you've voted, and everyone in the plan sees them once it is decided. In a small plan, the totals can show how each person voted. We keep plans and chat for 12 months after the plan's date, unless you save the plan as a memory."],
  ["What you type from a plan link, with no account", "Your first name if you add it, your answer, your votes, and what you add to the plan. One short suggestion, if you choose to write one. Only the person who decides the plan sees the suggestion, with your first name or “Guest”. We delete the suggestion 30 days after the plan's date, or when you delete it. If it is reported, our safety desk keeps a copy for 3 years."],
  ["Your private plan answers", "Budget and “not tonight” items, to find a place that fits everyone. No one else in the plan sees them; we keep them 30 days after the plan."],
  ["Allergies, diet and faith", "Only if you say yes, to filter places. We clear them at once when you delete them or take back your yes."],
  ["Reviews, photos, saves and who you follow", "To share your view. You choose who sees your reviews. We keep them until you delete them or your account."],
  ["Places you have been", "The place or event and the date, when you tap “We're here” or say yes to “Did you go?”. We keep them for 24 months."],
  ["Table bookings and shared bills", "The table details you give, which the venue gets, and who owes what. We keep them for 24 months. What you approved is kept for 7 years. After your account is deleted, a record of what you approved keeps only that you approved it, for what and when: our nightly clean-up removes the name and notes you typed, once the approval is used or has run out. Your account's random ID stays in the record. If we let an AI model read a venue's answer to your table request, an AI provider in the USA can get that answer and the date, the time and how many people, but not the name on the table or any phone number."],
  ["Your questions to Tilly", "To suggest places and events. We keep the words for 90 days, and what Tilly understood for 12 months. Tilly works by fixed rules on our own servers. If we switch on live answers, your question, or the words you want help with for a review, can go to an AI provider in the USA (Groq, Cerebras or Google), and search words to Brave Search, but only if you are signed in and only after you say yes to Tilly. On the web, we ask you before your first question to Tilly, and the question waits for your answer. If you are not signed in, Tilly answers by the fixed rules only. You can say yes or no in your privacy settings. After a no, Tilly does not answer you. On a plan link it is different: a guest who is not signed in can ask Tilly there without being asked first. So can you while you are signed in, if this browser is a guest on that plan, also after a no to Tilly. Our own fixed rules answer there, and no AI provider gets the question."],
  ["In this browser", "Your sign-in, light or dark, places, events and plans you save before you sign in, the plan links you opened and when, and small settings and marks that make the site work, and, until you close the tab, what you typed before you sign in and your questions to Tilly. If you turn on “I'm under 18”, a cookie says so for up to 60 days. After you join a plan by its link, a cookie knows you there for up to 30 days."],
  ["Device and security data", "A random ID for this browser, the type of device and the address you connect from, to stop abuse and keep sign-in safe. We keep device records for 90 days after the last use."],
];

export default function PrivacyAtAGlance() {
  const full = landingPage("/privacy/app/");
  const mail = <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>;
  return (
    <div className="c-wrap c-narrow c-stack" style={{ paddingTop: "1.5rem", maxWidth: 720 }}>
      <Text variant="title-1" as="h1">Privacy at a glance</Text>
      <Text variant="body-lg" color="text-2" as="p">What we collect when you use Plansy on the web, why, and how you stay in control.</Text>
      <ul className="c-stack" style={{ margin: 0, paddingLeft: "1.25rem", gap: "0.375rem" }}>
        <li>We never sell your data and never use it for ads.</li>
        <li>We ask before we use your allergies, diet or faith, at the moment you need it. You can say no and still use Plansy. On the web we never take your location: you type an area.</li>
        <li>Your budget, no-gos and allergies are never shown to friends or venues.</li>
        <li>Nothing is booked or paid without your tap. Plansy never holds your money.</li>
        <li>Plansy is for people aged 13 and over. If you&apos;re under 18, use it with a parent&apos;s or guardian&apos;s permission.</li>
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
        <Text variant="caption" color="muted" as="p" style={{ marginTop: "0.75rem" }}>Map tiles come from OpenFreeMap, which sees your connection address and the part of the map you look at when the map loads. Place data comes from open map data, public pages, venues and Takes: business facts only, never reviewers&apos; names, photos or profiles.</Text>
      </section>
      <section aria-labelledby="rights-h" className="c-panel-flat">
        <Text variant="title-3" as="h2" id="rights-h">Your rights</Text>
        <ul className="c-stack" style={{ margin: "0.75rem 0 0", paddingLeft: "1.25rem", gap: "0.375rem" }}>
          <li>See what we hold about you, and get a copy.</li>
          <li>Correct anything that&apos;s wrong.</li>
          <li>Delete your account. We remove it within 14 days. Some records stay longer, such as proof of your consents (7 years).</li>
          <li>Withdraw any consent at any time, one switch at a time, in <Link href="/me/privacy">your privacy settings</Link>.</li>
          <li>Complain to the Office of the Data Protection Commissioner (ODPC).</li>
        </ul>
      </section>
      <section aria-labelledby="who-h" className="c-panel-flat">
        <Text variant="title-3" as="h2" id="who-h">Who we are</Text>
        <Text variant="body" color="text-2" as="p" style={{ marginTop: "0.75rem" }}>Plansy is run by Nucleus Cloud Limited, a private limited company registered in Kenya (company number PVT-AJUX26XK), trading as Jenga Labs. To ask a question or use a right, email {mail}.</Text>
      </section>
      <Notice tone="dusk">
        This is a summary. {full ? <>Read the <a href={full}>full privacy notice</a>, a draft until a lawyer has read it.</> : <>The full privacy notice is a draft until a lawyer has read it. Email {mail} for a copy.</>}
      </Notice>
    </div>
  );
}

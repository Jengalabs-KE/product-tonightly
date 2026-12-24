// The words of the landing site's /child-safety/ page (apps/site), unchanged, so this address works while the site
// has none. ../_lib/site-pages.test.tsx fails when the two differ.
import type { Metadata } from "next";
import Link from "next/link";
import { Text } from "@tonightly/ui-web";
import { SUPPORT_EMAIL, landingPage } from "@/src/legal-links";
import { LegalPage, List, P } from "../_lib/legal";

export const metadata: Metadata = {
  title: "Child safety standards",
  description: "Plansy's standards against child sexual abuse and exploitation.",
  alternates: { canonical: "/child-safety" },
};

const MAIL_SUBJECT = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("Child safety report")}`;

export default function ChildSafety() {
  const SUPPORT_PAGE = landingPage("/support/");
  return (
    <LegalPage title="Zero tolerance for child abuse.">
      <P>Plansy&apos;s standards against child sexual abuse and exploitation (CSAE). Plansy is made by Nucleus Cloud Limited. Last updated 8 December 2026.</P>
      <Text variant="title-3" as="h2" id="age">Who can use Plansy</Text>
      <P>
        Plansy is for people aged 13 and over. Anyone under 18 needs a parent&apos;s or guardian&apos;s permission. Our terms of use say so.
        Places for adults carry a label, &quot;18+, bring ID&quot; or &quot;21+, bring ID&quot;, and the venue checks at the door. If we learn that
        someone under 13 has an account, we close it and delete their data.
      </P>

      <Text variant="title-3" as="h2" id="zero-tolerance">Zero tolerance</Text>
      <P>Plansy does not allow any content or behaviour that sexually abuses or exploits children. This includes:</P>
      <List>
        <li>child sexual abuse material (CSAM) of any kind, real, drawn or made by AI;</li>
        <li>sexualising a child in words, photos or videos;</li>
        <li>grooming: building contact with a child in order to abuse them;</li>
        <li>sextortion, or trafficking or selling a child;</li>
        <li>links to, or requests for, any of the above.</li>
      </List>
      <P>This applies everywhere in Plansy: Takes (reviews), photos, comments, profiles, plans, plan chat and messages to us.</P>

      <Text variant="title-3" as="h2" id="report">How to report</Text>
      <List>
        <li><strong>In the app:</strong> on a Take, a comment or a person&apos;s profile, tap <strong>Report</strong> and choose &quot;Sexual content&quot; or &quot;Something illegal&quot;. Then also email us (below), so a person looks at it first.</li>
        <li><strong>By email:</strong> write to <a href={MAIL_SUBJECT}>{SUPPORT_EMAIL}</a> with &quot;Child safety report&quot; in the subject. Use this for anything in a plan or plan chat too. Tell us where you saw it (a link, the place or plan name, or the person&apos;s name in the app). Please do not send us copies of the images.</li>
      </List>
      <Text variant="body" as="p" className="c-panel-flat">
        If a child is in danger now, call the police on <strong>999</strong> or <strong>112</strong>. In Kenya you can also call the{" "}
        <strong>Child Helpline on 116</strong>, free, at any time.
      </Text>

      <Text variant="title-3" as="h2" id="what-we-do">What we do</Text>
      <List>
        <li><strong>Remove it</strong> as soon as we see it, and hide it from everyone while we check.</li>
        <li><strong>Ban the account</strong> for good, and stop it coming back with a new account where we can.</li>
        <li><strong>Keep the evidence</strong> safely, with access limited to the people handling the case, so the police can use it.</li>
        <li><strong>Report it to the relevant authorities</strong>, such as the Directorate of Criminal Investigations and the National Police Service in Kenya, and, where it applies, the National Center for Missing &amp; Exploited Children (NCMEC) CyberTipline.</li>
        <li><strong>Work with the police</strong> on any investigation, as the law requires.</li>
      </List>

      <Text variant="title-3" as="h2" id="law">The law we follow</Text>
      <P>
        We follow Kenyan law, including the Children Act 2022 and the Computer Misuse and Cybercrimes Act 2018, which make
        child pornography and the abuse of children online crimes. We also follow the app store rules of Apple and Google.
      </P>

      <Text variant="title-3" as="h2" id="contact">Child safety contact</Text>
      <P>
        Nucleus Cloud Limited (company number PVT-AJUX26XK), trading as Jenga Labs, which makes Plansy.
        Email: <a href={MAIL_SUBJECT}>{SUPPORT_EMAIL}</a>. This contact can speak about our child safety
        work and how we handle reports.
      </P>
      <P>See also our <Link href="/terms">terms of use</Link> and {SUPPORT_PAGE ? <a href={SUPPORT_PAGE}>support</a> : "support"}.</P>
    </LegalPage>
  );
}

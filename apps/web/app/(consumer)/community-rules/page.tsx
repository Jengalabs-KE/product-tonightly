// The words of docs/legal/04-community-rules.md, unchanged, with the [bracketed] gaps left as they are. Only the part
// that document shows to users. page.test.tsx fails when this page and the document differ.
import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, List, P, Section } from "../_lib/legal";

export const metadata: Metadata = {
  title: "Community rules",
  description: "What you can and cannot post on Plansy.",
  alternates: { canonical: "/community-rules" },
};

/** The text is not approved by an advocate. Set to false only when the document has no open marks left. */
const DRAFT = true;

export default function CommunityRules() {
  return (
    <LegalPage title="Plansy community rules" draft={DRAFT}>
      <P><strong>Version:</strong> [CR-1].</P>
      <P>Plansy works because people share honest views about real nights out. These rules keep it useful and safe.</P>
      <Section title="Be honest">
        <List>
          <li>Review places and events you actually went to.</li>
          <li>Say what happened. Negative reviews are welcome when they are true.</li>
          <li>Do not post reviews you were paid, given free things or pressured to write. Venue owners and staff must not review their own venue or a competitor.</li>
          <li>If you got something free (for example, an invited tasting), say so in the review.</li>
          <li>A review written in return for money, a gift, a free meal or a discount, or to get a better score for a venue, is removed. Paying Plansy never keeps a review up or takes one down.</li>
        </List>
      </Section>
      <Section title="Be fair to people">
        <List>
          <li>Talk about the place, the food, the service, not people&apos;s looks, tribe, religion, gender or other personal traits.</li>
          <li>No hate speech, threats, harassment or bullying.</li>
          <li><strong>No doxxing:</strong> do not post anyone&apos;s phone number, home address, number plate, or a photo that shows a person&apos;s face without their agreement. Staff may be named by first name only if they are wearing a name badge, and only for praise or plain facts.</li>
          <li>No sexual content. Anything involving a child is removed at once and reported to the authorities.</li>
        </List>
      </Section>
      <Section title="Keep it legal and safe">
        <List>
          <li>No content that encourages violence, crime or drink-spiking.</li>
          <li>No selling drugs, weapons or fake tickets.</li>
          <li>No ticket touting above face value through Plansy.</li>
          <li>Safety reports (&quot;no lighting in the car park&quot;, &quot;bouncers were rough&quot;) are welcome. We check them fast.</li>
        </List>
      </Section>
      <Section title="Respect other people's work">
        <List>
          <li>Post photos you took. Do not copy other people&apos;s photos, posters or reviews.</li>
          <li><strong>People in your photos.</strong> If someone can be recognised in your photo (their face, a name tag, or your caption names them), post it only if they agreed. This includes friends, venue staff and people in a crowd. Never post a photo where a child can be recognised. When you add a photo, you tell us who is in it; a photo without that answer is shown only to you. <strong>(From P2 step 2.4; not live yet: today nobody is asked who is in a photo.)</strong></li>
          <li>If you are in someone&apos;s photo and did not agree, use <strong>Report</strong>. We hide the photo at once and decide within 24 hours. <strong>(From P2 step 2.4; not live yet: today a report can only target a whole Take, and a personal_data report hides it only when its text holds a phone number.)</strong></li>
          <li>Event posters may be shared by the promoter or venue, or forwarded to us so we can list the event; we store them only with the owner&apos;s agreement.</li>
        </List>
      </Section>
      <Section title="Parties and plans">
        <List>
          <li>Private party addresses are for invited guests only. Do not share them.</li>
          <li>Do not add people to plans or crews to spam them.</li>
        </List>
      </Section>
      <Section title="What happens if rules are broken">
        <List>
          <li>Our AI tools flag possible problems; <strong>people decide</strong> on removals. Three things are hidden automatically until a person checks: phone numbers in posts, clear spam, and abusive or sexual words (slurs, explicit sexual words and direct abuse) in Takes and comments.</li>
          <li>If we remove your content or limit your account, we tell you which rule and why. <strong>You can appeal once</strong>, and a different person reviews it.</li>
          <li>Serious or repeated breaks can lead to account suspension or closure.</li>
          <li>Every 6 months we publish how many items we removed and why.</li>
        </List>
      </Section>
      <Section title="Report something">
        <P>Use <strong>Report</strong> on any review, photo, profile, plan, party or event. For legal notices (copyright, defamation, privacy), see the <Link href="/takedown-policy">takedown policy [link]</Link>.</P>
      </Section>
    </LegalPage>
  );
}

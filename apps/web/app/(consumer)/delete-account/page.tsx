// The words of the landing site's /delete-account/ page (apps/site), unchanged, so this address works while the site
// has none. ../_lib/site-pages.test.tsx fails when the two differ.
import type { Metadata } from "next";
import Link from "next/link";
import { partiesOn } from "@tonightly/contracts";
import { Text } from "@tonightly/ui-web";
import { SUPPORT_EMAIL, privacyHref } from "@/src/legal-links";
import { LegalPage, List, P } from "../_lib/legal";

export const metadata: Metadata = {
  title: "Delete your account",
  description: "How to delete your Plansy account and what we delete and keep.",
  alternates: { canonical: "/delete-account" },
};

const MAIL_SUBJECT = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("Delete my Plansy account")}`;

// PARTIES is read on each request, not when the site is built.
export const dynamic = "force-dynamic";

export default function DeleteAccount() {
  const partyWords = partiesOn(process.env) ? " A party you host that others have joined or answered stays for them. If it is still to come, it is called off when your account is deleted, and those coming are told. Your answer to a party, with your first name, stays on its guest list until your account is deleted." : "";
  return (
    <LegalPage title="Delete your Plansy account.">
      <P>Plansy, by Nucleus Cloud Limited. You can delete your account in the app, or ask us here without the app. It is done within 14 days.</P>
      <Text variant="title-3" as="h2" id="in-the-app">In the app</Text>
      <List numbered>
        <li>Open Plansy and tap <strong>Me</strong>.</li>
        <li>Tap <strong>Settings</strong>.</li>
        <li>Under <strong>Privacy</strong>, tap <strong>Delete my account</strong>.</li>
        <li>Choose whether to keep your Takes public as &quot;Former user&quot; (see below).</li>
        <li>Tap <strong>Delete my account</strong>, type <strong>DELETE</strong> and confirm.</li>
      </List>
      <P>You are signed out on your other phones at once, and you can sign in again to keep your account until it is deleted. Want a copy first? In Settings, tap <strong>Download my data</strong> before you delete.</P>

      <Text variant="title-3" as="h2" id="without-the-app">Without the app</Text>
      <List numbered>
        <li>Email <a href={MAIL_SUBJECT}>{SUPPORT_EMAIL}</a> with the subject &quot;Delete my Plansy account&quot;.</li>
        <li>Give the phone number you use with Plansy. Only the owner of that number can ask.</li>
        <li>We check it is you before we delete anything: we send a code to that number, or ask you to reply from it.</li>
        <li>We delete the account within 14 days and email you when it is done.</li>
      </List>

      <Text variant="title-3" as="h2" id="what-we-delete">What we delete</Text>
      <P>
        You are signed out and your profile is hidden at once. You have 7 days to change your mind: email us
        and we stop it. Then our nightly clean-up deletes the account for good. Within 14 days in all we delete:
      </P>
      <List>
        <li>your account, phone number and profile (name, photo, area, bio);</li>
        <li>your allergies, diet and faith, and your private plan answers;</li>
        <li>your votes, plan chat messages, saves, follows and contact matches;</li>
        <li>plans and crews you were the only one left in;</li>
        <li>your photos and files, except the photos in Takes you keep;</li>
        <li>your questions to Tilly;</li>
        <li>your Takes (reviews), unless you chose to keep them as &quot;Former user&quot;.</li>
      </List>
      <P>
        <strong>Keeping your Takes as &quot;Former user&quot;.</strong> If you choose this, your Takes stay public with no name, no profile photo and no
        link to you. Photos you put in them stay too. Otherwise they are deleted with the account.
      </P>

      <Text variant="title-3" as="h2" id="what-we-keep">What we keep, and for how long</Text>
      <P>Some things stay after your account is gone. These are the main ones:</P>
      <List>
        <li><strong>Proof of your consents</strong> (what you agreed to, and when): 7 years.</li>
        <li><strong>Booking and payment records</strong>, without your name or notes: bookings 24 months, payment records 7 years.</li>
        <li><strong>Reports of abuse and bans</strong>: 3 years.</li>
        <li><strong>Your part of a shared bill</strong> stays for the others, without your name: 24 months.</li>
        <li><strong>Events you sent us that were listed</strong> stay on Plansy, without your contact details.</li>
        <li><strong>Records of what you approved</strong>, with your account's random ID: 7 years. After your account is deleted, a record of what you approved keeps only that you approved it, for what and when: our nightly clean-up removes the name and notes you typed, once the approval is used or has run out.</li>
        <li><strong>Records of what Plansy did for you</strong>, with your account's random ID: 7 years.</li>
        <li><strong>A claim you made on a venue in your account</strong>, with your role, any link you gave and your account's random ID: 7 years after it ends. If it is still open, it ends when your account is deleted. A claim sent with the form on our website is not tied to your account, so it stays. To have it deleted, email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.</li>
        <li><strong>Things you typed for others</strong>, such as a plan's title, a crew's name, a note on a suggestion or a friend's name: as long as the plan or crew is kept.</li>
        <li><strong>Your account's random ID on a deletion list</strong>, so that a restored backup cannot bring your account back: 45 days.</li>
        <li><strong>With Takes you keep</strong>, a scrambled code of the phone and network used, to stop fake reviews: 90 days.</li>
        <li><strong>Backups</strong> clear on their own within <span className="tbc">[to be confirmed]</span> days. If we ever restore one, we delete your account again before it is used.</li>
        <li><strong>Counts</strong> that cannot identify you stay in our statistics.</li>
      </List>
      <P>Plans with other members stay for them, without your messages. If you organise one, someone else in it takes over as soon as you ask us to delete your account, and everyone in it is told. You do not get it back if you change your mind. If nobody else in it can run it, it is called off when your account is deleted. Plans where everyone else only used the link are deleted.{partyWords}</P>

      <Text variant="title-3" as="h2" id="some-data">Delete some data, keep your account</Text>
      <List>
        <li><strong>A Take or its photos:</strong> open the Take and choose Delete.</li>
        <li><strong>Allergies, diet and faith:</strong> Me, Settings, &quot;Allergies, diet and faith&quot;. Clear them, or take back your consent; they are deleted at once.</li>
        <li><strong>Permissions</strong> (location, contacts, microphone, personalised picks): Me, Settings, &quot;Permissions&quot;. Each switch turns one use off.</li>
        <li><strong>Anything else:</strong> email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> and tell us what to delete. We do it within 14 days. What you sent with a form on our website can take longer: a person deletes that by hand, once a month. If a notice of your form went to our mail box, that copy can stay longer. We keep a removal request itself, and what we did, for 7 years.</li>
      </List>

      <Text variant="title-3" as="h2" id="more">More</Text>
      <P>
        Read the <Link href={privacyHref()}>app privacy notice</Link> for everything we hold and your rights under Kenya&apos;s Data
        Protection Act 2019. Plansy is run by Nucleus Cloud Limited (company number PVT-AJUX26XK), trading as Jenga Labs.
      </P>
    </LegalPage>
  );
}

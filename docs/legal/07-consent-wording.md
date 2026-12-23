# 07. Consent wording, by type and version

> **Draft, not legal advice; for review by a Kenyan advocate.** Version 0.5, 23 Dec 2026 (age line in C-WAC and C-WAG: from 13, decision 58); version 0.4, 23 Dec 2026 (N-GW added); version 0.3, 30 Nov 2026 (C-WAC, C-WAG and C-WAG-T added for decision 36, WG3).

Every consent the app asks for is written here, word for word, with an ID and a version. **The app must show exactly these words**, and store the consent ID and version with each answer (`consents.type`, `consents.wording_version` in `plan/02`). B37's "done" test: every consent in the app matches a version here.

## Rules for every consent (Act s.32; ODPC consent guidance, 30 Nov 2023)

1. **One purpose per ask.** Never bundled with the terms or with another consent.
2. **Asked at the moment of use**, not all at sign-up (except where the feature starts at sign-up).
3. **Yes and No look equal.** Same size, same colour weight. No pre-ticked boxes.
4. **Saying No never blocks** the rest of the app. The screen says what still works.
5. **Plain words, English first;** Swahili in V1 (each Swahili text gets its own version, for example `C-LOC-1-sw`).
6. **Our ask comes before the phone's own permission pop-up.** If the user says No to us, we never trigger the phone's pop-up.
7. **Withdraw any time** in Settings → Privacy → Permissions, in one tap. Withdrawal takes effect at once and is recorded as its own row.
8. **Record:** user, consent ID, version, Yes or No, time, surface (iOS, Android, web, WhatsApp), app version.
9. **Changing words:** a material change needs a new version and a new ask. A typo fix gets a minor version (1.1) and no new ask. Never edit a live version.
10. **Proof kept 7 years** [A], then deleted.

## Register

| ID | Type (`consents.type`) | Asked when | Legal basis | Current version |
| --- | --- | --- | --- | --- |
| C-LOC | `location` | First tap on Near me, Right Now, travel fairness or verified visit | Consent | 1 |
| C-LIVE | `live_location` **(new type, see note)** | Each time the user taps Share my plan with live location | Consent, per night | 1 |
| C-CON | `contacts` | First tap on "Invite from contacts" | Consent | 1 |
| C-MIC | `microphone` | First voice note or spoken Ask | Consent | 1 |
| C-AI | `ai_assistant` **(new type, 8 Dec 2026)** | The first question to Tilly in the app (typed, tapped or from a link), before it is sent | Consent | 1 |
| C-NOT | `notifications` | When the user creates or joins a plan | Consent (OS) | 1 |
| C-SEN | `sensitive_profile` | Onboarding step "Allergies, diet and faith", or the first time the user adds one | Explicit consent | 1 |
| C-PER | `personalisation` | Sign-up, its own screen | Consent | 1 |
| C-MKT | `marketing` | Settings, or a one-off offer after the user's third plan | Consent, separate | 1 |
| C-WAR | `whatsapp_reminders` | When the user joins a plan and picks WhatsApp for reminders (in the app, or in a 1:1 chat with Tilly) | Consent | 1 |
| C-WAC | `whatsapp_chat` **(new type, see note)** | The first time a person writes to the Plansy people number to plan (for example "JOIN K7Q2" or "start our planning session"), before Tilly does anything with their messages | Consent (DRAFT for the advocate) | 1 |
| C-WAG | `whatsapp_group` **(new type, see note)** | Each time a person asks to join a Plansy Plan group, in their own 1:1 chat or on the plan link page, before they get the group invite link | Consent, per Plan group (DRAFT for the advocate) | 1 |
| C-WAG-T | `whatsapp_group` (pilot only) | Hand-run Plan group test in pilot stage A (WG-T), before the desk adds or invites anyone | Consent, per test plan (DRAFT for the advocate) | 1 |
| C-POS | `poster_reuse` **(stored on `event_submissions`)** | When a promoter or user submits a poster | Consent | 1 |
| C-PHO | people in a Take photo (stored on `take_media.people_consent`, not built yet) | Each time an author adds a photo to a Take, or edits one that has no answer | The author's statement that people in the photo agreed (DRAFT for the advocate, `docs/product/23` question 2) | 1 |
| C-WL | waitlist (stored on `waitlist`) | Landing site sign-up (B05) | Consent | 1 |
| V-OPT | venue messaging opt-in (stored on `venue_messaging_optins`) | Venue claim flow | Consent of the business | 1 |

Not consents (do not show as one): accepting the **terms of use** (`TOU-x`) and **venue terms** (`VT-x`) is a contract; store the accepted version, but never put a data consent inside that screen.

---

## C-LOC v1: location while using the app

- **Drafted:** 29 Nov 2026. **Live from:** [app release]. **Status:** draft.
- **Title:** Use your location?
- **Body:** Plansy uses your location while the app is open to show what's near you and to find places that are fair for everyone in your plan. We don't keep a history of where you've been. Friends never see your location unless you share it for a night.
- **Buttons:** [Allow while using the app] [Not now]
- **If No:** You can type an area instead, like "Westlands".
- **Then:** phone's own pop-up ("While using the app" only; never "Always").
- **Settings line:** Location: used for "near me" and fair travel. [On/Off]

## C-LIVE v1: live location for one night

- **Drafted:** 29 Nov 2026. **Status:** draft.
- **Title:** Share your live location tonight?
- **Body:** [Contact name] will see where you are until [time] or until you stop sharing. It turns off by itself. We don't keep the trail afterwards.
- **Buttons:** [Share until [time]] [Don't share]
- **If No:** You can still share your plan without your location.
- **Note:** asked every time; never remembered as a standing yes. Needs a new type `live_location` in the `consents` enum (B08 owner to add).

## C-CON v1: contacts

- **Drafted:** 29 Nov 2026. **Status:** draft.
- **Title:** Find friends from your contacts?
- **Body:** Your phone scrambles each number before anything leaves it, and we throw away every number that doesn't match a Plansy user. We never see names or other details. We only learn which of your contacts already use Plansy. We never message anyone unless you pick them and tap Send.
- **Buttons:** [Find my friends] [Invite by link instead]
- **If No:** Share a plan link on WhatsApp or anywhere else.
- **Settings line:** Contacts: used to find friends already on Plansy. [On/Off]. Turning it off deletes your matches.

## C-MIC v1: microphone (voice notes)

- **Drafted:** 29 Nov 2026. **Status:** draft.
- **Title:** Use your microphone?
- **Body:** Hold to talk for up to 60 seconds. Plansy turns your voice note into text for your review or search. The recording is deleted once your review is posted, or after 7 days if you don't post it. It's never used to train AI.
- **Buttons:** [Allow microphone] [Type instead]
- **Note:** "never used to train AI" must be true in the speech provider's contract (`dpia/05`).

## C-AI v1: Tilly, the AI helper (app stores)

- **Drafted:** 8 Dec 2026. **Status:** draft. **Why:** Apple's guideline 5.1.2(i) asks apps to name the outside AI service that gets personal data and to ask before the first send. Google expects the same in the Data safety form.
- **Asked:** before the first question to Tilly leaves the phone; again only if the words change (rule 9). Signed in, the answer is stored with the account; signed out, on the phone.
- **Title:** Ask Tilly, our AI helper?
- **Body:** To answer, Plansy sends your question, and the details Tilly needs such as area, time, budget and group size, to an outside AI service: Groq, Cerebras or Google Gemini. When Tilly looks on the web, search words from your question go to Brave Search. We don't send your name, phone number or contacts, so please leave personal details out of your questions. These services may keep what they receive under their own terms. Tilly can get things wrong, so check before you go.
- **Buttons:** [Allow and ask] [Not now]
- **If no:** You can still explore places and plan with friends without Tilly.
- **Settings line:** Tilly, the AI helper [On/Off]. Asks Groq, Cerebras or Google Gemini to answer your questions, and Brave Search for web results.
- **Note:** the AI providers are the free hosts in plan/19 rows 1.10 and 1.11; Brave Search is the live web search (decision 18). Not covered yet: event text people send to Tilly (posters, links) is to be read by the same AI services (`apps/api/src/modules/ask/reader.ts`) and is not behind this ask; C-POS does not name them. Fix before that reader is switched on. If the provider list changes, this text gets a new version. A no-training contract or paid tier is an open item (advocate and Nilay).

## C-NOT v1: notifications

- **Drafted:** 29 Nov 2026. **Status:** draft.
- **Title:** Get plan updates?
- **Body:** We'll tell you when friends vote, when the plan is locked, and before you head out. You choose what you get in Settings. No more than [3] a day unless your plan is tonight.
- **Buttons:** [Turn on] [Not now]

## C-SEN v1: allergies, diet and faith (sensitive)

- **Drafted:** 29 Nov 2026. **Status:** draft.
- **Title:** Allergies, diet and faith
- **Body:** Tell us about allergies or food rules so we can filter places and flag dishes. This can be sensitive information about your health or beliefs. It is used **only** to filter places. It is never shown to friends or venues, and never used for ads. Allergen information comes from venues; always tell staff about allergies when you order.
- **Checkbox (unticked):** ☐ I agree that Plansy can use this information to filter places for me.
- **Buttons:** [Save] [Skip]
- **If No:** You can still search and filter by diet each time, without saving it.
- **Settings line:** Allergies, diet and faith: [Edit] [Delete all]. Deleting clears it at once.
- **Note:** explicit consent needs the separate tick, not just Save (Act ss.44–46).

## C-PER v1: personalisation

- **Drafted:** 29 Nov 2026. **Status:** draft.
- **Title:** Picks made for you?
- **Body:** Plansy can learn what you like from what you open, save, vote for and book, and use it to suggest places and events. Turn this off and you'll see what's popular in your city instead.
- **Buttons:** [Personalise for me] [Show popular picks]
- **Settings line:** Personalised picks [On/Off]. Off stops new learning and deletes your taste profile within 24 hours.

## C-MKT v1: marketing

- **Drafted:** 29 Nov 2026. **Status:** draft.
- **Title:** News and offers from Plansy?
- **Body:** Occasional messages about new features and deals, by [push / email / WhatsApp]. At most [2] a week. Stop any time by replying STOP or in Settings.
- **Buttons:** [Yes, send me offers] [No thanks]
- **Default:** off. One channel per tick if more than one channel is offered.

## C-WAR v1: WhatsApp reminders

- **Drafted:** 29 Nov 2026. **Status:** draft.
- **Body:** Get reminders for this plan on WhatsApp at [number]? Only messages about your plans and bookings. Reply STOP to end them.
- **Buttons:** [Yes, use WhatsApp] [Use app notifications]

## C-WAC v1: planning with Tilly in a 1:1 WhatsApp chat (free mode)

> **DRAFT for the advocate (decision 21).** Added 30 Nov 2026 for decision 36 (free mode, audit B48 section 3.3). Not live.

**Why a new consent and not C-WAR:** C-WAR covers reminders for a plan the person already joined. It does not cover Tilly reading and acting on what a person writes in a chat to plan a night (their RSVP, vote, suggestions, a private budget or "no alcohol tonight"). In free mode many friends have no Plansy account and never saw the terms or the privacy notice. So the first message back from Tilly must say what happens and ask.

- **Drafted:** 30 Nov 2026. **Status:** draft.
- **Asked:** once per WhatsApp number, in the first reply to a person who writes to the people number to plan. Asked again only if the words change (rule 9). A person who already has a Plansy account and said yes to C-WAC is not asked again.
- **Message (from Tilly, as an interactive message with two buttons):**
  > Hi, I'm Tilly, Plansy's assistant. I'm an AI.
  > I can run this plan with you here: who's in, the time, ideas, the vote, booking and reminders.
  > To do that, Plansy keeps what you send me in this chat for 30 days, and the plan for 12 months. Anything private you tell me, like a budget, is never shown to the group.
  > Plansy is for people aged 13 and over. If you're under 18, use it with a parent's or guardian's permission. More: [short link to the privacy notice]
  > OK to go ahead?
- **Buttons:** [Yes, let's plan] [No, use the link]
- **If No:** "No problem. You can still vote here without chatting: [plan link]. I won't message you again." Plansy keeps only the record of the No and the plan code, and sends nothing more.
- **For the organiser** (who starts with "start our planning session…"): the same words, with the first line "I can plan this with you here and with your friends who join."
- **Settings line (users with an account):** WhatsApp planning chats with Tilly [On/Off]. Off: Tilly stops replying to plan messages; plans continue in the app.
- **Stop any time:** reply STOP. Tilly confirms once and sends nothing more for any plan. Recorded as a withdrawal row.
- **Note:** needs a new type `whatsapp_chat` in the `consents` enum (B08 owner to add). Consents from people without an account are stored against the hashed WhatsApp number (surface `whatsapp`). Reminders still need C-WAR, asked in the same chat with the C-WAR words. Private needs said in the chat (budget, "no pork") are kept as private plan answers for this plan only (30 days after the plan date); saving allergies, diet or faith to a profile still needs C-SEN in the app.

## C-WAG v1: joining a Plansy Plan group (paid mode)

> **DRAFT for the advocate (decision 21).** Added 30 Nov 2026 for decision 36 (paid mode, audit B48 sections 3.3 and 4). Not live. Plan groups are built in V1 only if the hand-run test passes, Meta grants the badge, and the advocate agrees.

**Rule:** nobody is added to a Plan group. Plansy cannot add people, and must not try. Each member says yes **themselves**, in their own 1:1 chat with Plansy or on the plan link page, after reading these words. Only then do they get the WhatsApp invite link. The organiser's yes never counts for anyone else.

- **Drafted:** 30 Nov 2026. **Status:** draft.
- **Asked:** each time a person asks to join a Plan group (one yes per group, never a standing yes).
- **Message in the 1:1 chat (from Tilly, interactive message):**
  > [Organiser's first name]'s plan: [occasion], [day] [time].
  > Plansy made a WhatsApp group for this plan. Before you join, here is how it works:
  > - I'm Tilly, Plansy's assistant. I'm an AI.
  > - In the group I only read messages that start with "Tilly" or "Plansy", replies to my messages, and short answers to my questions (like 1, 2, IN or OUT) sent within 30 minutes of my question.
  > - Everything else in the group is dropped at once. Plansy does not store it and never sends it to an AI.
  > - The messages I do read are kept for 30 days. The plan (who's in, the vote, the booking) is kept for 12 months.
  > - Everyone in the group can see your phone number and name. That is how WhatsApp groups work.
  > - Tell me private things, like a budget or allergies, here in this chat, not in the group.
  > - Plansy deletes the group 48 hours after the night. I'll warn you a day before.
  > - Leave the group any time, or send me STOP.
  > Plansy is for people aged 13 and over. If you're under 18, use it with a parent's or guardian's permission. More: [short link to the privacy notice]
  > Join the group?
- **Buttons:** [Yes, join the group] [No, just vote here]
- **Then (Yes):** Tilly sends the WhatsApp group invite link.
- **If No:** "No problem. You're still in the plan. Vote and get updates here, or on the link: [plan link]." Saying No never removes the person from the plan (rule 4).
- **On the plan link page (web):** the same bullet points, then an unticked box: ☐ I want to join the WhatsApp group for this plan. I have read how Plansy works in the group. Button: [Get the group link]. Without the tick the page still lets them vote and RSVP.
- **First post in the group (pinned), not a consent but must match the words above:** "Hi, I'm Plansy's assistant, Tilly (AI). I run this plan: who's in, where, booking, reminders, the bill. I only read messages that start with Tilly or Plansy, replies to me, or quick answers to my questions. Everything else I ignore and don't keep. This group is deleted 48 hours after the night. Leave any time."
- **Stop any time:** leaving the group, or STOP in the 1:1 chat, ends it. On STOP, Plansy removes the person from the group and stops reading their messages. Leaving the group does not remove them from the plan. Recorded as a withdrawal row.
- **Note:** needs a new type `whatsapp_group` in the `consents` enum, with the `group_id` stored on the row (B08 owner to add). The 30-minute window and the "Tilly"/"Plansy" prefixes must match the build (WG5 filter); if the build changes, the words get a new version. Asking for C-WAG presumes C-WAC for that person.

## C-WAG-T v1: hand-run Plan group test (pilot stage A only)

> **DRAFT for the advocate (decision 21).** Added 30 Nov 2026 for decision 36 (audit B48 section 5.3, WG-T). For a test of 6 to 10 crews over about 2 weekends. Not for the product.

**Why separate:** in the hand-run test a **person** on Plansy's desk runs the group from a WhatsApp Business **app** number. There is no filter: the desk person sees every message in the group. In half the crews the desk number is added to the **crew's own group**. The C-WAG promise ("I only read messages meant for me") would not be true, so the test needs its own words.

- **Drafted:** 30 Nov 2026. **Status:** draft.
- **Asked:** by the desk person, in a 1:1 WhatsApp chat with **each** member, before the desk number is added to any group or any invite is sent. The desk number is added to a crew's own group only after **every** member has said yes; one No means that crew uses a new Plansy group or the 1:1 version instead.
- **Message (from the desk):**
  > Hi [first name], this is [desk first name] from Plansy. [Organiser's first name] asked us to help plan [occasion] on [day]. We're testing a new way to plan in a WhatsApp group, run by a person from our team, not by AI.
  > - I will be able to see every message in the group while I'm in it. I'll only act on messages about the plan and won't copy, keep or share anything else.
  > - Everyone in the group sees each other's numbers, as usual on WhatsApp.
  > - I leave the group, or delete it if Plansy made it, 48 hours after the night, and delete the chat from our phone.
  > - We keep only notes about the plan (who came, where, how it went) for 12 months, with no names, to learn from the test.
  > - You can say no and still come. You can ask me to leave at any time.
  > Is it OK for me to be in the group? Reply YES or NO.
- **If No:** the crew plans in 1:1 chats or by link; the person is never added to anything.
- **Note:** a hand-run test with written notice may not need the advocate first (audit WG-T), but ask (advocate question 23 in `README.md`). The desk phone is a company phone with a screen lock; the desk person signs a short confidentiality note before the test. Record each YES or NO in the test sheet with the time.

## C-POS v1: poster reuse (submissions)

- **Drafted:** 29 Nov 2026. **Status:** draft.
- **Body (to promoter or venue):** Can Plansy show this poster on the event's page? You confirm you own it or have the right to share it. You can ask us to take it down at any time.
- **Buttons:** [Yes, show it] [No, just use the details]
- **Body (to a user forwarding someone else's poster):** Thanks! We'll use the details to list the event. We won't show the poster unless the organiser agrees.
- **Note:** no question to the forwarding user; the poster is deleted 30 days after a decision unless the owner agreed (`plan/02`).

## C-PHO v1: who is in this photo (Takes)

> **DRAFT for the advocate.** Added 8 Dec 2026 for T32 (`docs/product/23-review-integrity-and-photo-consent.md`, section 3). Not live: P2 step 2.4 builds it.

- **Drafted:** 8 Dec 2026. **Status:** draft.
- **Asked:** for each photo, when the author adds it to a Take; and once for each older photo with no answer.
- **Title:** Who's in this photo?
- **Body:** Only post people who agreed to be in it. Never post a photo where a child can be recognised. If someone asks us to remove a photo of them, we take it down.
- **Buttons (same size, nothing pre-selected):** [No one I could recognise] [People who agreed to be posted]
- **If neither:** the photo is saved but only you can see it: "Only you can see this photo. Tell us who is in it to share it."
- **Note:** not a data consent from the people in the photo; it records the author's statement, with the time and this version, on `take_media.people_consent` (`no_people` or `people_agreed`; `unset` until answered). Answering never lifts a hide set after a report: that is a separate staff-only state (`hidden_by_report`, `docs/product/23` section 3.2). Whether this is enough under s.32 is advocate question 2 in `docs/product/23`.

## N-GW v1: a guest types a suggestion on a plan link (a notice, not a consent)

> **DRAFT for the advocate.** Added 23 Dec 2026 (`plan/25`). Behind the switches `I_DECIDE` and `I_DECIDE_WORDS`, both off in production.

- **Drafted:** 23 Dec 2026. **Status:** draft.
- **Shown:** on the guest page of an "I decide" plan, above the box "In your own words", before anything is typed.
- **Body:** [Organiser's first name, or "The organiser"] sees this, with your first name or "Guest". Other people on the plan don't. It is deleted 30 days after the plan's date, or when you delete it. If it is reported, our safety desk keeps a copy for 3 years. **Please do not add phone numbers or private details.**
- **Buttons:** [Send my suggestion]; later [Edit] [Delete]
- **To the organiser, when they report one:** It leaves this plan at once, for you and for the person who wrote it. Our safety desk keeps a copy for 3 years.
- **Note:** no yes is asked for or stored: the person chooses to type and send. Whether notice is enough here, or a consent is needed, is for the advocate. The numbers come from one place in the code (`packages/contracts/src/i-decide.ts`); change them there and here together.

## C-WL v1: waitlist (landing site)

- **Drafted:** 29 Nov 2026. **Status:** draft.
- **Body:** We'll use your [phone/email] to tell you when Plansy opens in your area. We delete it 90 days after launch if you don't join. [Privacy notice]
- **Checkbox (unticked):** ☐ Also send me launch news and offers. (This is C-MKT and is stored as a separate consent.)
- **Button:** [Join the waitlist]
- **Note:** B05 should store `C-WL-1` with the sign-up.

## V-OPT v1: venue WhatsApp booking opt-in

- **Drafted:** 29 Nov 2026. **Status:** draft.
- **Question (claim flow):** May Plansy send booking requests to this WhatsApp number: [number]?
- **Body:** Each request comes from a guest who tapped "Request a table". You reply yes, no or another time. No marketing. Reply STOP any time.
- **Buttons:** [Yes, send booking requests] [No, not now]
- **Other ways to opt in:** the venue messages our number first and says yes to the same words; or staff agree on a recorded call where the same words are read out. Each records the method and evidence.

---

## Change log

| Date | ID and version | Change | By |
| --- | --- | --- | --- |
| 29 Nov 2026 | All v1 | First draft | B37 |
| 30 Nov 2026 | C-CON v1 (still draft, never live) | Body no longer says "we never see your contacts": scrambled numbers can be guessed (`dpia/02`), so the promise was too strong | B37 review |
| 30 Nov 2026 | C-WAC v1, C-WAG v1, C-WAG-T v1 (new, draft for the advocate); C-WAR "asked when" now includes the 1:1 chat | Decision 36: free 1:1 WhatsApp planning, Plan groups, hand-run test (audit B48 s.4) | WG3 |
| 8 Dec 2026 | C-AI v1 (new, draft) | App store review: name the AI services and ask before the first question to Tilly | Store readiness |
| 8 Dec 2026 | C-PHO v1 (new, draft for the advocate) | T32: the line an author sees when adding a photo to a Take (`docs/product/23`) | ps32 |
| 23 Dec 2026 | N-GW v1 (new, draft for the advocate) | The note a guest reads before typing a suggestion on a plan link (`plan/25`) | idecide-suggest |
| 23 Dec 2026 | C-WAC v1 and C-WAG v1: the age line now says from 13, under 18 with a parent's or guardian's permission. Still version 1: both are drafts, no public user has seen them, and nobody is asked again | Decision 58 |

# 07. Consent wording, by type and version

> **Draft, not legal advice; for review by a Kenyan advocate.** Version 0.2, 30 Nov 2026.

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
| C-NOT | `notifications` | When the user creates or joins a plan | Consent (OS) | 1 |
| C-SEN | `sensitive_profile` | Onboarding step "Allergies, diet and faith", or the first time the user adds one | Explicit consent | 1 |
| C-PER | `personalisation` | Sign-up, its own screen | Consent | 1 |
| C-MKT | `marketing` | Settings, or a one-off offer after the user's third plan | Consent, separate | 1 |
| C-WAR | `whatsapp_reminders` | When the user joins a plan and picks WhatsApp for reminders | Consent | 1 |
| C-POS | `poster_reuse` **(stored on `event_submissions`)** | When a promoter or user submits a poster | Consent | 1 |
| C-WL | waitlist (stored on `waitlist`) | Landing site sign-up (B05) | Consent | 1 |
| V-OPT | venue messaging opt-in (stored on `venue_messaging_optins`) | Venue claim flow | Consent of the business | 1 |

Not consents (do not show as one): accepting the **terms of use** (`TOU-x`) and **venue terms** (`VT-x`) is a contract; store the accepted version, but never put a data consent inside that screen.

---

## C-LOC v1: location while using the app

- **Drafted:** 29 Nov 2026. **Live from:** [app release]. **Status:** draft.
- **Title:** Use your location?
- **Body:** Tonightly uses your location while the app is open to show what's near you and to find places that are fair for everyone in your plan. We don't keep a history of where you've been. Friends never see your location unless you share it for a night.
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
- **Body:** Your phone scrambles each number before anything leaves it, and we throw away every number that doesn't match a Tonightly user. We never see names or other details. We only learn which of your contacts already use Tonightly. We never message anyone unless you pick them and tap Send.
- **Buttons:** [Find my friends] [Invite by link instead]
- **If No:** Share a plan link on WhatsApp or anywhere else.
- **Settings line:** Contacts: used to find friends already on Tonightly. [On/Off]. Turning it off deletes your matches.

## C-MIC v1: microphone (voice notes)

- **Drafted:** 29 Nov 2026. **Status:** draft.
- **Title:** Use your microphone?
- **Body:** Hold to talk for up to 60 seconds. Tonightly turns your voice note into text for your review or search. The recording is deleted once your review is posted, or after 7 days if you don't post it. It's never used to train AI.
- **Buttons:** [Allow microphone] [Type instead]
- **Note:** "never used to train AI" must be true in the speech provider's contract (`dpia/05`).

## C-NOT v1: notifications

- **Drafted:** 29 Nov 2026. **Status:** draft.
- **Title:** Get plan updates?
- **Body:** We'll tell you when friends vote, when the plan is locked, and before you head out. You choose what you get in Settings. No more than [3] a day unless your plan is tonight.
- **Buttons:** [Turn on] [Not now]

## C-SEN v1: allergies, diet and faith (sensitive)

- **Drafted:** 29 Nov 2026. **Status:** draft.
- **Title:** Allergies, diet and faith
- **Body:** Tell us about allergies or food rules so we can filter places and flag dishes. This can be sensitive information about your health or beliefs. It is used **only** to filter places. It is never shown to friends or venues, and never used for ads. Allergen information comes from venues; always tell staff about allergies when you order.
- **Checkbox (unticked):** ☐ I agree that Tonightly can use this information to filter places for me.
- **Buttons:** [Save] [Skip]
- **If No:** You can still search and filter by diet each time, without saving it.
- **Settings line:** Allergies, diet and faith: [Edit] [Delete all]. Deleting clears it at once.
- **Note:** explicit consent needs the separate tick, not just Save (Act ss.44–46).

## C-PER v1: personalisation

- **Drafted:** 29 Nov 2026. **Status:** draft.
- **Title:** Picks made for you?
- **Body:** Tonightly can learn what you like from what you open, save, vote for and book, and use it to suggest places and events. Turn this off and you'll see what's popular in your city instead.
- **Buttons:** [Personalise for me] [Show popular picks]
- **Settings line:** Personalised picks [On/Off]. Off stops new learning and deletes your taste profile within 24 hours.

## C-MKT v1: marketing

- **Drafted:** 29 Nov 2026. **Status:** draft.
- **Title:** News and offers from Tonightly?
- **Body:** Occasional messages about new features and deals, by [push / email / WhatsApp]. At most [2] a week. Stop any time by replying STOP or in Settings.
- **Buttons:** [Yes, send me offers] [No thanks]
- **Default:** off. One channel per tick if more than one channel is offered.

## C-WAR v1: WhatsApp reminders

- **Drafted:** 29 Nov 2026. **Status:** draft.
- **Body:** Get reminders for this plan on WhatsApp at [number]? Only messages about your plans and bookings. Reply STOP to end them.
- **Buttons:** [Yes, use WhatsApp] [Use app notifications]

## C-POS v1: poster reuse (submissions)

- **Drafted:** 29 Nov 2026. **Status:** draft.
- **Body (to promoter or venue):** Can Tonightly show this poster on the event's page? You confirm you own it or have the right to share it. You can ask us to take it down at any time.
- **Buttons:** [Yes, show it] [No, just use the details]
- **Body (to a user forwarding someone else's poster):** Thanks! We'll use the details to list the event. We won't show the poster unless the organiser agrees.
- **Note:** no question to the forwarding user; the poster is deleted 30 days after a decision unless the owner agreed (`plan/02`).

## C-WL v1: waitlist (landing site)

- **Drafted:** 29 Nov 2026. **Status:** draft.
- **Body:** We'll use your [phone/email] to tell you when Tonightly opens in your area. We delete it 90 days after launch if you don't join. [Privacy notice]
- **Checkbox (unticked):** ☐ Also send me launch news and offers. (This is C-MKT and is stored as a separate consent.)
- **Button:** [Join the waitlist]
- **Note:** B05 should store `C-WL-1` with the sign-up.

## V-OPT v1: venue WhatsApp booking opt-in

- **Drafted:** 29 Nov 2026. **Status:** draft.
- **Question (claim flow):** May Tonightly send booking requests to this WhatsApp number: [number]?
- **Body:** Each request comes from a guest who tapped "Request a table". You reply yes, no or another time. No marketing. Reply STOP any time.
- **Buttons:** [Yes, send booking requests] [No, not now]
- **Other ways to opt in:** the venue messages our number first and says yes to the same words; or staff agree on a recorded call where the same words are read out. Each records the method and evidence.

---

## Change log

| Date | ID and version | Change | By |
| --- | --- | --- | --- |
| 29 Nov 2026 | All v1 | First draft | B37 |
| 30 Nov 2026 | C-CON v1 (still draft, never live) | Body no longer says "we never see your contacts": scrambled numbers can be guessed (`dpia/02`), so the promise was too strong | B37 review |

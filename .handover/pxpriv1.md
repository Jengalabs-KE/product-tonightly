# pxpriv1: the public privacy pages say what is so

Status: finished

Ran as the brief names (model and effort: medium). It is on the branch given to this session; the repository's rule wants another name, so rename it when it lands.

## The answer

- **M2 (website `/privacy`): the untrue words are mended. One major point stays open** (`docs/OPEN-ITEMS.md`, point 1). It needs a step this session was not allowed to take.
- **M3 (website `/privacy/app`): the untrue words are mended. One major point stays open** (point 3): it can not be told from the code. The advocate's points are rows too.
- **Minor 16 (the two app notices differ): closed.** The web app's page now says the same facts, names the company and a contact, and links the full notice when the website has an address. A test compares the two.

## The count

One statement is one table row, one list item or one paragraph, in the words before this change. A statement with one untrue part counts as untrue. "Untrue" includes true words that left out something that matters.

| Page | Statements | True | Untrue, now mended | Open: can not be told from the code, or for a person or the advocate |
| --- | --- | --- | --- | --- |
| website `/privacy` | 34 | 21 | 3 | 10 |
| website `/privacy/app` | 114 | 79 | 13 | 22 |
| web app `/privacy` | 18 | 11 | 7 | 0 |
| Total | 166 | 111 | 23 | 32 |

Also added, because the page left them out: ten keep times, two rows of who gets data, and a part on Plansy in a browser.
No promise was weakened to save work. No code of the pages' behaviour had to change: they set no cookie, count nobody, load nothing from elsewhere and send nothing before the form is sent.

## Every changed word

1. `apps/site/src/pages/privacy/app.astro`
   - Old: const updated = '24 December 2026'; const version = 'App notice, draft 0.4';
   - New: const updated = '30 December 2026'; const version = 'App notice, draft 0.5';
2. `apps/site/src/pages/privacy/app.astro`
   - Old: for the Plansy app on iPhone and Android, and for plan links opened in a browser.
   - New: for the Plansy app on iPhone and Android, for Plansy in a browser, and for plan links opened in a browser.
3. `apps/site/src/pages/privacy/app.astro`
   - Old: The app asks before it uses your location, your contacts or your microphone. It asks the first time you use that feature. You can say no and still use the rest of the app.
   - New: The app asks before it uses your location, your contacts or your microphone. It asks the first time you use that feature. You can say no and still use the rest of the app. Finding friends from your contacts and voice notes are not switched on yet, so today it uses neither.
4. `apps/site/src/pages/privacy/app.astro`
   - Old: Nothing today. The app reads the numbers on your phone and scrambles each one on the phone. Matching them with Plansy users is not switched on yet. When it is, only the scrambled codes will be sent,
   - New: Nothing. This is not switched on yet: today the app does not read your contacts. When it is on, and only after you say yes, the app will read the numbers and scramble each one on the phone. Only the scrambled codes will be sent,
5. `apps/site/src/pages/privacy/app.astro`
   - Old: Spoken questions to Tilly are switched off in this version of the app, and no speech-to-text provider receives any audio yet.
   - New: Nothing. Voice notes, for Tilly and for reviews, are not switched on yet, and no speech-to-text provider receives any audio.
6. `apps/site/src/pages/privacy/app.astro`
   - Old: We delete it once your review is posted,
   - New: We will delete it once your review is posted,
7. `apps/site/src/pages/privacy/app.astro`
   - Old: if you don't post it. It is not used to train AI.
   - New: if you don't post it. We will not use it to train AI.
8. `apps/site/src/pages/privacy/app.astro`
   - Old: To personalise your feed and suggestions.
   - New: To personalise your feed and suggestions. With your yes we also use the tastes you pick and the places you have been.
9. `apps/site/src/pages/privacy/app.astro`
   - Old: To fix and improve the app. They go to our own servers only.
   - New: To fix and improve the app. They go to our own servers only. Today our servers do not take them in or keep them. Plansy in a browser does not send them.
10. `apps/site/src/pages/privacy/app.astro`
   - Old: Today the app does not send them to us. See the permissions table.
   - New: Today the app does not read them or send them to us. See the permissions table.
11. `apps/site/src/pages/privacy/app.astro`
   - Old: That list holds no names or answers.
   - New: That list holds each link's code, the plan's title and its day. It holds no names or answers. When you join, we may keep a scrambled code made from your internet address for about 2 days, to stop abuse.
12. `apps/site/src/pages/privacy/app.astro`
   - Old: Tilly and AI
   - New: Plansy in a browser The same account works on our website for planning. These things are different there: Your browser keeps what the site needs to work: your sign-in, a random number for this browser, light or dark, places you save and up to 5 plans you start before you sign in, and the plan links you opened. Signing out clears your account's details from the browser. If you turn on "I'm under 18", a cookie says so for up to 60 days, so pages leave 18+ and 21+ places out. It goes when you turn that off or sign out. It never asks your browser for your position, your contacts, your camera or your microphone. You type an area instead. Maps come from OpenFreeMap. When a map loads, it gets your internet address and the part of the map you look at. You can ask Tilly a question there before you have said yes or no to Tilly. The website does not ask you first. You can turn Tilly off in your privacy settings, and from then on it does not answer you. The things this notice says are under Settings in the app are under Me, then "Privacy and consents". Tilly and AI
13. `apps/site/src/pages/privacy/app.astro`
   - Old: Tilly answers from answers we prepared in advance.
   - New: Tilly works on our own servers with fixed rules, and picks from the places and events we list.
14. `apps/site/src/pages/privacy/app.astro`
   - Old: The app asks you first. Before
   - New: The app on your phone asks you first. Before
15. `apps/site/src/pages/privacy/app.astro`
   - Old: Your name, photo, votes, pitches and plan chat. Never your budget,
   - New: Your name, photo, whether you're coming, your suggestions, plan chat, your "We're here" and "I'm home safe" taps and your part of a shared bill. Of the votes, only the totals. Never your budget,
16. `apps/site/src/pages/privacy/app.astro`
   - Old: SMS provider
   - New: The venue you book a table with The date and time, how many people, the first name for the table and any note you add To hold the table you ask for. OpenFreeMap, for maps in a browser Your internet address and the part of the map you look at To draw the map. SMS provider
17. `apps/site/src/pages/privacy/app.astro`
   - Old: Your questions to Tilly (the words) 90 days
   - New: Your questions to Tilly (the words) 90 days What Tilly understood from a question, such as the area, day and budget, and what it did 12 months. If you delete your account, it stays without your name. Reviews, comments, saves, who you follow and your crews Until you delete them or your account. We clear a review you delete after 14 days. Posters you send us 30 days after we decide on the event, unless you agreed we can use the poster again Testers' feedback 3 years, or until you delete your account Testers' invite codes 30 days after they stop working Sign-in codes 1 day Sign-ins that have ended 30 days Scrambled code made from your internet address, to limit too many tries 2 days Scrambled code for the phone and network a review came from, to spot fake reviews 90 days
18. `apps/site/src/pages/privacy/app.astro`
   - Old: Allergies, diet, faith and private plan answers sit in separate tables that only you can read.
   - New: Allergies, diet, faith and private plan answers sit in separate tables. No other person who uses Plansy can read them. The people who run our servers can reach the database.
19. `apps/site/src/pages/privacy/index.astro`
   - Old: the organiser's name and the event's details
   - New: the organiser's name, the event's details and your tick that you organise it or may list it
20. `apps/site/src/pages/privacy/index.astro`
   - Old: If you ticked the box, to send you booking requests on WhatsApp, which WhatsApp's owner, Meta, carries.
   - New: If you ticked the box: when booking requests start, to send them to you on WhatsApp, which WhatsApp's owner, Meta, carries. We do not send them yet.
21. `apps/site/src/pages/privacy/index.astro`
   - Old: Netlify, the company that hosts this website, receives and keeps each form you send. It may
   - New: Netlify, the company that hosts this website, receives and keeps each form you send, with the time you opened the form. We use that time to spot entries sent too fast to be a person. Netlify may
22. `apps/site/src/lib/forms/schema.ts`
   - Old: CONSENT_VERSION = '2026-12-24'
   - New: CONSENT_VERSION = '2026-12-30'
23. `apps/site/tests/forms.test.ts`
   - Old: consent_version: '2026-12-24'
   - New: consent_version: '2026-12-30'
24. `apps/site/src/pages/privacy/app.astro`
   - Old: 30 days in our main database, 24 months in our statistics store, then only totals
   - New: Not kept today. Once our servers take them in: 30 days in our main database, 24 months in our statistics store, then only totals

The web page `/privacy` (`apps/web/app/(consumer)/privacy/page.tsx`), every line that changed:

```diff
-// informing at the point of collection). A plain summary of the draft notice in docs/legal/01; the
-// full notice with company and contact details replaces it after legal review.
+// informing at the point of collection). A plain summary of the app notice on the landing site
+// (apps/site/src/pages/privacy/app.astro). When one changes, change the other: page.test.tsx compares them.
+import { SUPPORT_EMAIL, landingPage } from "@/src/legal-links";
-  ["Your phone number and first name", "To sign you in with a code and to show your crew who you are. Nobody else sees your number."],
-  ["What you do in plans", "Pitches, votes, time answers and plan chat, to run the plan. You see the vote totals once you've voted, and everyone in the plan sees them once it is decided. In a small plan, the totals can show how each person voted."],
+  ["Your phone number", "To sign you in with a code. It is not on your profile. The company that sends the SMS gets it. If you paid a shared bill, the M-Pesa number you give shows to the plan until the bill is settled or dropped."],
+  ["Your profile", "First name, and a photo, city, bio, favourite food and how you like to go out if you add them. Other people signed in to Plansy can open it, but not someone you block. If you hide yourself from search, only people in your plans and crews can."],
+  ["What you do in plans", "Suggestions, votes, time answers and plan chat, to run the plan. You see the vote totals once you've voted, and everyone in the plan sees them once it is decided. In a small plan, the totals can show how each person voted. We keep plans and chat for 12 months after the plan's date, unless you save the plan as a memory."],
-  ["Your private plan answers", "Budget and “not tonight” items, to find a place that fits everyone. Only you see them; we keep them 30 days after the plan."],
-  ["Saves and settings", "Places and events you save, your theme and privacy choices."],
-  ["Device and security data", "A random ID for this browser, the type of device and the address you connect from, to stop abuse and keep sign-in safe."],
+  ["Your private plan answers", "Budget and “not tonight” items, to find a place that fits everyone. No one else in the plan sees them; we keep them 30 days after the plan."],
+  ["Allergies, diet and faith", "Only if you say yes, to filter places. We clear them at once when you delete them or take back your yes."],
+  ["Reviews, photos, saves and who you follow", "To share your view. You choose who sees your reviews. We keep them until you delete them or your account."],
+  ["Places you have been", "The place or event and the date, when you tap “We're here” or say yes to “Did you go?”. We keep them for 24 months."],
+  ["Table bookings and shared bills", "The table details you give, which the venue gets, and who owes what. We keep them for 24 months. What you approved is kept for 7 years."],
+  ["Your questions to Tilly", "To suggest places and events. We keep the words for 90 days, and what Tilly understood for 12 months. Today no AI provider receives any of your data. On the web, Tilly answers before you have said yes or no; you can turn Tilly off in your privacy settings."],
+  ["In this browser", "Your sign-in, light or dark, and places and plans you save before you sign in. If you turn on “I'm under 18”, a cookie says so for up to 60 days. After you join a plan by its link, a cookie knows you there for up to 30 days."],
+  ["Device and security data", "A random ID for this browser, the type of device and the address you connect from, to stop abuse and keep sign-in safe. We keep device records for 90 days after the last use."],
+  const full = landingPage("/privacy/app/");
+  const mail = <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>;
-        <li>We never sell your data.</li>
-        <li>We ask before we use anything sensitive (location, allergies, diet, faith), at the moment you need it. You can say no and still use Plansy.</li>
+        <li>We never sell your data and never use it for ads.</li>
+        <li>We ask before we use your allergies, diet or faith, at the moment you need it. You can say no and still use Plansy. On the web we never ask for your location: you type an area.</li>
+        <li>Plansy is for people aged 13 and over. If you&apos;re under 18, use it with a parent&apos;s or guardian&apos;s permission.</li>
-        <Text variant="caption" color="muted" as="p" style={{ marginTop: "0.75rem" }}>Map tiles come from OpenFreeMap, which sees your connection address when the map loads. Place data comes from open map data, public pages, venues and Takes: business facts only, never reviewers' names, photos or profiles.</Text>
+        <Text variant="caption" color="muted" as="p" style={{ marginTop: "0.75rem" }}>Map tiles come from OpenFreeMap, which sees your connection address and the part of the map you look at when the map loads. Place data comes from open map data, public pages, venues and Takes: business facts only, never reviewers&apos; names, photos or profiles.</Text>
-          <li>Delete your account. We remove it within 14 days.</li>
+          <li>Delete your account. We remove it within 14 days. Some records stay longer, such as proof of your consents (7 years).</li>
-      <Notice tone="dusk">This is a summary of our privacy notice. The full notice, with our company and contact details and how to make a request, is published here before the public launch.</Notice>
+      <section aria-labelledby="who-h" className="c-panel-flat">
+        <Text variant="title-3" as="h2" id="who-h">Who we are</Text>
+        <Text variant="body" color="text-2" as="p" style={{ marginTop: "0.75rem" }}>Plansy is run by Nucleus Cloud Limited, a private limited company registered in Kenya (company number PVT-AJUX26XK), trading as Jenga Labs. To ask a question or use a right, email {mail}.</Text>
+      </section>
+      <Notice tone="dusk">
+        This is a summary. {full ? <>Read the <a href={full}>full privacy notice</a>, a draft until a lawyer has read it.</> : <>The full privacy notice is a draft until a lawyer has read it. Email {mail} for a copy.</>}
+      </Notice>
```

Also new: tests in `apps/site/tests/app-privacy.test.ts` (4) and `apps/web/app/(consumer)/privacy/page.test.tsx` (4), and six rows in `docs/OPEN-ITEMS.md`.

## For the orchestrator

- The consent version of the website's forms moved from `2026-12-24` to `2026-12-30`, because its own rule says to when the notice changes. The one expected value in `apps/site/tests/forms.test.ts` moved with it. pxwalk16 owns the forms: if it moves the version too, keep the later date.
- `STATUS.md` is not touched.

## Tests

- Website, all tests: `# tests 45`, `# pass 45`, `# fail 0` (before: 41 of 41).
- Website, whole build with its type check: 0 errors, 0 warnings, 0 hints, `15 page(s) built`. Lint: clean.
- Web app, privacy, privacy settings, legal links, venue words and terms: `Test Files 12 passed (12)`, `Tests 58 passed (58)`.
- Web app, size check: `First screens: 67 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.7 KB.`
- Web app, types and lint: clean.
- Red without the change: with the old pages back, the website had `# pass 40`, `# fail 5` (the four new tests and the consent date), and the web app `Tests 4 failed (4)`.
- After those runs one table row changed (App use events) with one more check in a new website test. The website's tests, build and lint ran again, all clean. That one check was not run against the old words by itself.
- The rest of the web app's tests were not run: nothing they read changed.

## Done when

- M2 and M3 closed, or named by page and severity: yes, named (points 1 and 3), the rest mended.
- Count of true, untrue and open statements here: yes.
- Every changed word here: yes.
- Pushed: yes, with this file.
- No test runs any more: yes.

## Known limits

- Checked against the code, the settings files and the jobs in the repository. The live server and its settings were not looked at.
- The pages are a draft until an advocate has read them.
- The biggest page of the web app is 0.3 KB under its limit. It is a plan page, not this one.

## What is left

The six rows in `docs/OPEN-ITEMS.md`. The detail of points 1 to 4 is in this session's closing message to the owner, not in the repository.

# Open items

## Before launch: for the lawyer (decision 60, 23 Dec 2026)

- **People under 18 using Plansy.** The terms say from 13, and under 18 with a parent's or guardian's permission. Is that line enough? Check Kenya Data Protection Act s.33 (a parent's consent for a child's data) and the data commissioner's children guidance note of Nov 2025.
- **Showing places that serve alcohol** in an app that under-18s may use. They carry the label "18+, bring ID", and are left out for anyone who told us they are under 18.

## Review findings

Review findings left open when their work merged (decision 144: minors do not block). One row per finding. Delete a row when it is fixed.

The full text and the suggested fix are in the review files, which are not on main: `pex06-c2.md` and `pex06-r2.md` on branch `oracle/pex06`; `pui03-r1.md` at commit 4538c5a9; `pui04-r1.md` on `oracle/pui04`; `pui05-r1.md` at commit 170037e7.

The major in pex06 check 2 was not caused by that work. Settle it before any partner email is sent. The pex06 round 2 minors have not been rechecked since the later fix.

| Source | File | Finding | Severity |
| --- | --- | --- | --- |
| pex06 check 2, #1 | ops/messages/partner-feeds/01-ticketer.md:11 (same in 02, 03, 05, 06, 07; README.md:45; 04-ticketer.md:11) | The concierge's page reader reads partners' event pages whenever a user asks, outside "nightly, and each event up to hourly". | major |
| pex06 check 2, #2 | services/discovery/src/discovery/freshness.py:193-197 (and :58-68, :161-164) | "Up to hourly" is not a ceiling on two edge paths. | minor |
| pex06 check 2, #3 | services/discovery/src/discovery/adapters/jsonld.py:228 with freshness.py:148-149 and fetch.py:205-206, :220-221 | A page that lists several events is re-read once per event, so more than once an hour. | minor |
| pex06 check 2, #4 | ops/messages/partner-feeds/01-ticketer.md:11 (fact lists in 01 to 03 and 05 to 07; README.md:45 "the facts listed") | The reader keeps more facts than the drafts list. | minor |
| pex06 check 2, #5 | ops/messages/partner-feeds/README.md:46 | The schedule line leaves out two things the re-check does. | low |
| pex06 check 2, #6 | ops/messages/partner-feeds/01-ticketer.md:11 (also 02, 03) | The feed ask lost "public" and "with ticket links". | low |
| pex06 round 2, #3 | ops/messages/partner-feeds/README.md:43-45 | The README does not say what a "no" to reading, or no reply, means for the reader. | minor |
| pex06 round 2, #4 | ops/messages/partner-feeds/01-ticketer.md:13 (line 13 of all seven; README.md:46) | The click-total promise has no owner and no built sum. | minor |
| pex06 round 2, #5 | .handover/pex06-emails.md:2 | The copied builder hand-over gives the model's full ID, which contains the AI vendor's product name (repo rule 8, decision 146). | low |
| pex06 round 2, #6 | ops/messages/partner-feeds/01-ticketer.md:3 | and :17-20 (same lines in all seven) Two small losses from the trim. | low |
| pui03 round 1, #1 | packages/ui-web/src/v2/exploreCard.tsx:147 (ui-native :149) | The Undo timer calls whichever `onNotForMe` the card holds when the 5 seconds end, and the hidden state belongs to the mounted card, not to the item. | minor |
| pui03 round 1, #2 | packages/ui-web/src/v2/exploreCard.tsx:169 (ui-native :171) | Undo at the edge of 5 seconds: `undo()` does not check that the timer has already fired. | minor |
| pui03 round 1, #3 | packages/ui-web/src/v2/exploreCard.tsx:150 (ui-native :152) | `onNotForMe` is never called when the page or app goes away inside the 5 seconds without an unmount: a closed or reloaded tab, a full-page link-out, an app killed in the background. | minor |
| pui03 round 1, #4 | packages/ui-web/src/v2/exploreCard.tsx:47 (ui-native :49) | A warning value the build has no words for draws no warning tag. | minor |
| pui03 round 1, #5 | packages/ui-web/src/v2/exploreCard.tsx:58 (ui-native :60) | A reason counts as personal by three code families only (`taste.`, `friends.`, `distance.`). | minor |
| pui03 round 1, #6 | packages/ui-web/src/v2/exploreCard.tsx:85 (ui-native :87) | The faces line trusts `personal: false`. | minor |
| pui03 round 1, #7 | packages/ui-web/src/v2/exploreCard.tsx:87 (ui-native :89) | A rating of 0 with a count of 0 is drawn: an unrated place sent as `{ rating: 0, count: 0 }` shows "0.0 Plansy" and says "Rated 0.0 out of 5". | minor |
| pui03 round 1, #8 | packages/ui-web/src/v2/exploreCard.tsx:293 | Web keyboard: after Not for me, focus is on Undo. | minor |
| pui03 round 1, #9 | packages/ui-web/src/v2/exploreCard.tsx:343 | Web long press: the "fired" mark is cleared only by the click that follows, or by the next touch. | minor |
| pui03 round 1, #10 | packages/ui-web/src/v2/exploreCard.tsx:393 (ui-native :367) | A card with a menu but no `onClick` / `onPress` does not open the menu on a long press, in either kit. | minor |
| pui03 round 1, #11 | packages/ui-native/test/exploreCard.test.tsx:302 | The phone kit has no test for the long press: not that it opens the menu, and not that it does not also call `onPress`. | minor |
| pui03 round 1, #12 | packages/ui-native/src/v2/exploreCard.tsx:261 | The phone kit finds a broken photo with `Image.prefetch`, a second fetch beside the one the photo itself makes. | minor |
| pui03 round 1, #13 | packages/ui-web/src/v2/exploreCardStories.tsx:59 (same line in ui-native) | The event warning story is "Sold out" with a Get tickets button under it (see `.shots/pui03/web-event-light-1440.png`). | minor |
| pui03 round 1, #14 | packages/ui-web/src/v2/exploreCard.tsx:388 | The card's main `button` holds block elements (`div.pho`, `div.np`, and the two `Text as="div"` lines at :365 and :366). | low |
| pui03 round 1, #15 | packages/ui-web/src/v2/exploreCard.tsx:245 | The photo error listener is bound once per photo address. | low |
| pui03 round 1, #16 | packages/ui-web/test/exploreCard.test.tsx:656 | The contrast test types the `--fill` (6%) and `--photo-glass` (45%) formulas by hand. | low |
| pui04 round 1, #1 | packages/ui-web/src/v2/v2.css:417 | The brief asks for a 3:1 control edge on the stepper buttons. | minor |
| pui04 round 1, #2 | packages/ui-web/src/v2/buzz.tsx:37 | The on-photo pill (`onPhoto`; packages/ui-native/src/v2/buzz.tsx:47) is white text on the kit's 45% glass tag. | minor |
| pui04 round 1, #3 | packages/ui-web/src/v2/buzz.tsx:107 | The buzz sheet always opens at the medium height (55% of the screen; packages/ui-native/src/v2/buzz.tsx:122). | minor |
| pui04 round 1, #4 | packages/ui-web/src/v2/goodFor.tsx:29 | A `groupSize` outside 2 to 20, or not a whole number, is clamped and rounded for display only (packages/ui-native/src/v2/goodFor.tsx:32). | minor |
| pui04 round 1, #5 | packages/ui-web/src/v2/buzz.tsx:20 | The link check lets a control character from U+0080 to U+009F through (packages/ui-native/src/v2/buzz.tsx:26); the note above it says a control character inside is no link. | minor |
| pui04 round 1, #6 | packages/ui-native/src/v2/goodFor.tsx:117 | On the phone the stepper buttons get their 44 by 44 from a negative margin, so 4 points of each button lie outside the 36-high pill that holds them. | minor |
| pui04 round 1, #7 | packages/ui-web/test/goodFor.test.tsx:220 | No test for a `groupSize` that is not a whole number or not a number, or for `value` and `groupSize` changing while the sheet is open (I tried these by hand: Done then sends the newest list with `groups` added once, and the number the person chose). | minor |
| pui04 round 1, #8 | packages/ui-web/src/v2/goodFor.tsx:65 | A tap on the Groups chip while the sheet is already open sets the count back to the start (same at packages/ui-native/src/v2/goodFor.tsx:65). | low |
| pui04 round 1, #9 | packages/ui-web/src/v2/buzz.tsx:82 | Two links from the same source have the same spoken name ("Open source: City guide"; packages/ui-native/src/v2/buzz.tsx:93). | low |
| pui04 round 1, #10 | .handover/pui04-build.md:1 | The merge commit db9943b on `oracle/pui04` names the build branch, and that branch name starts with the AI vendor's name (repo rule 8, decision 146). | low |
| pui05 round 1, #1 | packages/ui-native/src/v2/tilly.tsx:168 | The "already reported" link is only forgotten when the user types. | minor |
| pui05 round 1, #2 | packages/ui-native/src/v2/tilly.tsx:47 | Only the first address in the text is ever reported. | minor |
| pui05 round 1, #3 | packages/ui-native/src/v2/tilly.tsx:170 | A paste is guessed from "the text grew by more than one letter". | minor |
| pui05 round 1, #4 | packages/ui-native/src/v2/tilly.tsx:171 | A reported link that is edited while other text follows it is reported again on every key press, each time half-edited (5 key presses gave 5 more calls: ".../men", ".../me", ".../m", ".../ma", ".../map"). | minor |
| pui05 round 1, #5 | packages/ui-native/src/v2/tilly.tsx:150 | The reported link is lost when the sheet closes, because the composer is removed. | minor |
| pui05 round 1, #6 | packages/ui-native/src/v2/tilly.tsx:51 | Closing marks stay in the reported address: "]", ">", a curly closing quote, "…", "'s", and the last ")" of "(see …/Jazz_(band))". | minor |
| pui05 round 1, #7 | packages/ui-native/src/v2/tilly.tsx:174 | Nothing stops the same text being sent twice. | minor |
| pui05 round 1, #8 | packages/ui-native/src/v2/tilly.tsx:109 | The composer is inside the kit Sheet's scroll view. | minor |
| pui05 round 1, #9 | packages/ui-native/src/v2/tilly.tsx:21 | The mic is 34 points, under the 36 point limit for sheets. | minor |
| pui05 round 1, #10 | packages/ui-native/src/v2/tilly.tsx:34 | `TillyButton` and both chips are drawn in `tilly.tsx`, not built from kit parts. | low |
| pui05 round 1, #11 | packages/ui-native/src/v2/structure.tsx:177 | Close is on the right; the UI plan puts it on the left for the Tilly sheet. | low |
| pui05 round 1, #12 | .shots/pui05/TillySheet-typing-light.png | Against `tilly-light.png` and `tilly-dark.png`: the prompts wrap onto three lines (about 124 points of a medium sheet) where the prototype has one row that scrolls sideways; "Ask Tilly…" for "Message Tilly"; a camera for the plus; a grey field for a white field on a glass bar. | low |
| pui05 round 1, #13 | packages/ui-native/src/v2/tilly.tsx:19 | "Kit tokens only" holds for colours, type and radius. | low |
| pui01 round 2, #1 | packages/ui-native/src/v2/structure.tsx:135 | The search field has a fixed height of 44, so the line spills out at iOS accessibility text sizes. Use `minHeight`. Review at commit d56fb495. | minor |
| pdes90 round 1, #1 | apps/api/test/contract/linkouts.test.ts | The group "counting once per user per target per day" has 3 failing tests (expected 6 got 7, expected 30 got 21, expected 25 got 21). They fail the same way on main (script at 85061070). The cause is not known. | not rated |
| pbb1 round 2, #9 | docs/business/08-business-model.md | Plan row B1 asks for a readable copy for Nilay. Only an out-of-date private page (version 1 or 2) exists, and he has not accepted it. Held for Nilay. Review on branch `oracle/pbb1`. | minor |
| pfsecip | apps/web/src/consumer/lib/server-api.ts | Public pages built by the web app's own server read the API without passing on the visitor's address, so those cached reads share one per-address limit (600 a minute). Guest pages, link previews and sign-in are counted per visitor. | minor |
| pxthatsme check, #2 (main's, not that work) | apps/api/test/contract/plans-late-close.test.ts:279 | Nine tests fail when run from about 18:00 Nairobi time: the dinner made 8 hours ahead crosses midnight. Make the dinner at a set time. | minor |
| merge seat, 23 Dec joined run | apps/mobile/src/features/night/__tests__/screens.test.tsx | "a 20 minute trip moves it: the same clock still has 24 minutes to go" failed once in a full run on a busy machine and passes alone: the test reads the screen too early. Wait for the trip time before reading. | minor |
| walk list, 23 Dec | apps/web/app/(venue)/_components/VenueHome.tsx:26; apps/site/src/pages/venues/index.astro; apps/site/src/components/sections/ForBusiness.astro:16 | The venue home and the website promise menu, photos, allergy info and a bookings list, which have no server side yet. The words are being corrected in pxvenwords (then keep this row for the missing features only); whether to build menus and bookings is the founder's question. | major |
| walk list, 23 Dec; docs/store/STORE-READINESS.md row 2 | apps/mobile/src/features/me/data/routes.ts:92-94 | The phone offers block, unblock and the blocked list, but main has no server route for them. Built on oracle/plsblock (376ee7565, 8 Dec) and never landed; pxblock finishes it. Must be on main before a store release, not needed for the friends' test. | major |
| walk, staff pages | `.review/pwalk14-r1.md` | 37 minor findings, listed there as N1 to N37. | minor |
| walk, web discovery | `.review/pwalk1-r1.md` | 20 minor findings. | minor |
| walk, web first visit | `.review/pwalk2-r1.md` | 21 minor findings. | minor |
| walk, web after the decision | `.review/pwalk4-r1.md` | 20 minor findings. | minor |
| pxtworeds read | apps/api/test/contract/plans-late-close.test.ts:455 | `olderPlan` reads the clock twice, so 'the closing time is at the start' can fail by chance. | minor |
| pxcons2 round 1 | apps/api/src/modules/whatsapp/jobs.ts | For a person who joined by WhatsApp, turning WhatsApp off in Settings does not reach the gateway. Task pxwaoff. WhatsApp must not go live before it is on main; do not run the consent clean-up with --delete before then. | major |
| walk, web plans | `.review/pwalk3-r1.md` | 21 minor findings. | minor |
| walk, web guest | `.review/pwalk5-r1.md` | 16 minor findings. | minor |
| walk, phone sign-up | `.review/pwalk8-r1.md` | 10 minor findings. | minor |
| walk, phone discovery | `.review/pwalk9-r1.md` | 29 minor findings. | minor |
| walk, phone planning | `.review/pwalk10-r1.md` | 24 minor findings. | minor |
| walk, phone night | `.review/pwalk11-r1.md` | 7 minor findings. | minor |
| walk, staff console | `.review/pwalk15-r1.md` | 36 minor findings. | minor |
| walk, website | `.review/pwalk16-r1.md` | 18 minor findings. | minor |
| walk, staff console, 24 Dec 2026 | `.review/pwalk15-r1.md`, blocker B3 | No way to add a staff member by work email. Before the public; repaired right after the list for the friends' test. | major |
| walk, staff console, 24 Dec 2026 | `.review/pwalk15-r1.md`, major M2 | A wrong listing on a takedown request cannot be swapped. Before the public. | major |
| walk, staff console, 24 Dec 2026 | `.review/pwalk15-r1.md`, major M4 | In the activity log, ops sees ids instead of staff names. Before the public. | major |
| pwfix-nightfacts read, 24 Dec 2026 | apps/web/app/(guest)/_components/guest/GuestApp.tsx | On a past plan, a called-off event now shows in place of 'That was the night'. | minor |
| pwfix-chk-h and pwfix-chk-k, 24 Dec 2026 | apps/mobile/src/features/plan/data/serverBookings.ts | A booking request that was drafted but never went out is shown on the phone as sent. Only with Tilly's live booking switched on; no build switches it on today. Fix before it is. | major |
| pxwaoff-chk, 24 Dec 2026, #2 | apps/api/src/worker/worker.ts | A "WhatsApp off" job that fails 6 times (about 5 minutes) is dropped: the app says off, and the person keeps getting messages until the clean-up is run by hand (docs/ops/CONSENT-CLEANUP.md). Older than that work. Fix: keep trying it until it works, with one alarm. | major |
| pxwaoff-chk, 24 Dec 2026, #3 | apps/api/src/modules/whatsapp/jobs.ts (`refsOf`) | WhatsApp off in Settings does not reach people who came in only by a 1:1 plan on WhatsApp, and the clean-up does not count them. That flow is switched off in staging and production. Fix before `WA_PEOPLE_FLOW=1`. | major |
| walk, parties, 24 Dec 2026 | `.review/pwalk7-r1.md` on branch `pwalk7-review-wzzgup`, blocker B1; apps/mobile/src/features/party/screens/Party.tsx:99-107 | A host cannot let a guest in or refuse one, on the phone or the web, so no guest gets the address while "I let each guest in" is on (it is on from the start). The server part works; no page calls it. List two; parties stay off until it is fixed. | major |
| walk, parties, 24 Dec 2026 | `.review/pwalk7-r1.md` on branch `pwalk7-review-wzzgup`, major M1; services/notify/src/catalogue.ts | No notice about a party is ever sent except the reminder: "wants to come", accepted, changed and message each fail as "unknown type"; by reading, refused, answered and called off do too. List two; parties stay off until it is fixed. | major |
| walk, parties, 24 Dec 2026 | `.review/pwalk7-r1.md` on branch `pwalk7-review-wzzgup`, major M2; apps/api/src/modules/plans/close.ts:74-79 and :268 | Calling a party off says "Everyone in it was told", but no guest is told, and an accepted guest's open page still shows the address. Undo is offered and does not work. List two; parties stay off until it is fixed. | major |
| walk, parties, 24 Dec 2026 | `.review/pwalk7-r1.md` on branch `pwalk7-review-wzzgup`, major M3; apps/api/src/modules/plans/routes.ts (`listPlans`) | Today and Plans open a party as an ordinary plan, and that page shares a link that says it has expired. List two; parties stay off until it is fixed. | major |
| walk, parties, 24 Dec 2026 | `.review/pwalk7-r1.md` on branch `pwalk7-review-wzzgup`, major M4; apps/mobile/app/(tabs)/plans.tsx:3-6; apps/web/app/(guest)/party/_components/NewParty.tsx:54 | Nothing leads to parties: no way in on the phone, and on the web the party link is gone after a reload. List two; parties stay off until it is fixed. | major |
| walk, parties, 24 Dec 2026 | `.review/pwalk7-r1.md` on branch `pwalk7-review-wzzgup`, major M5; apps/mobile/src/features/party/screens/NewParty.tsx:85; GuestParty.tsx:93 and :116 | "You can add it later", but no page can change a party's address, day or time, or write to its guests. A guest let in to a party with no address never learns where to go. List two; parties stay off until it is fixed. | major |
| walk, parties, 24 Dec 2026 | `.review/pwalk7-r1.md` on branch `pwalk7-review-wzzgup`, major M6; apps/mobile/src/features/party/logic/party.ts:60 | On the phone a party can be at most five days away. The web takes any day up to a year ahead. List two; parties stay off until it is fixed. | major |
| pwfix-chk-n, 24 Dec 2026 ("Seen, not counted") | apps/web/app/(consumer)/me/privacy/_parts/PrivacyConsents.tsx | The website still asks a yes for contacts, though the server cannot match them yet. The same fault was a major on the phone and is fixed there ("opens soon"). Older than the stack-g pieces, and none of them fixes it. The check did not count it; it is a major here because the phone's was. Fix: "opens soon" on the web too; an earlier yes can still be taken back. | major |
| venue terms, 24 Dec 2026 | docs/legal/03-venue-terms.md | Blanks in the draft: the date and version, how long the opt-in record is kept, the time to reply to a booking, the price list link, the fee for each booking and its free-until date, and the payment partner. An advocate must read it too. Until the terms are final nobody can claim a venue (`VENUE_TERMS.final` is `false`). | waits for the owner |
| pxagent2-chk, 24 December 2026, minor 1 | `.review/pxagent2-chk.md`; services/agents/src/booking/state-machine.ts (`closeWithVenue`) | If staff pause the agent when a request ends, the venue is never told, also after the pause is lifted: it is marked as told though the note was refused. Mark it as told only when the note really left. **Must be fixed before any real venue.** | minor; before any real venue |
| pxagent2-chk, 24 December 2026, minor 2 | `.review/pxagent2-chk.md`; the same cause as minor 1 | The booking screen says "The venue was told" when it was not: after a staff pause, or when all 6 messages to the venue are used. The same fix as minor 1. **Must be fixed before any real venue.** | minor; before any real venue |
| food-needs-kept check, 24 Dec 2026 | apps/api/src/modules/users/routes.ts (`putMySensitive`) | An older phone build can still save "Nut allergy" and "Gluten-free" without reading the account first. Close it when no older build is in use. | major until every phone has the new build |
| food-needs-kept check, 24 Dec 2026 | apps/api/src/modules/users/routes.ts (`putMySensitive`) | On an older build's Privacy page, an allergy with no chip in sign-up cannot be taken off by itself. It stays and is shown. | minor |
| food-needs-kept check, 24 Dec 2026 | apps/mobile/src/features/onboarding/screens/Needs.tsx | After an app restart, taking off "Nut allergy" also takes off a peanut allergy that was there before it. | minor |
| food-needs-kept check, 24 Dec 2026 | apps/mobile/src/features/onboarding/screens/Taste.tsx | Phone sign-up taste page: Next with nothing picked does not check that the same person is still signed in. | minor |
| food-needs-kept check, 24 Dec 2026 | apps/api/src/modules/users/routes.ts (`putMySensitive`) | An older build can still lose diet and faith choices it has no button for. | minor |
| food-needs-kept check, 24 Dec 2026 | apps/api/src/modules/users/routes.ts (`putMySensitive`) | An older build's Privacy page can say saved when one allergy was not removed. | minor |
| food-needs-kept check, 24 Dec 2026 | apps/mobile/src/features/onboarding/screens/Needs.tsx | Phone food-needs page: in a narrow case during sign-up, a tap that is not yet saved can be forgotten and shown unticked. | minor |
| food-needs-kept check, 24 Dec 2026 | apps/mobile/src/features/onboarding/__tests__/needsAnyOrder.test.tsx | The test does not check every item: chosen needs added on another phone are not covered. | minor, tests |
| food-needs-kept check, 24 Dec 2026 | apps/mobile/src/features/onboarding/__tests__/screens.test.tsx | "saves the first name" fails now and then on a busy machine. | test repair |
| food-needs-kept check, 24 Dec 2026 | apps/mobile/src/features/place/__tests__/premium.test.tsx | The place page test M3-13 failed once in 10 runs. | test repair |
| pxagreed check, #2 | `.review/pxagreed-chk.md`; apps/web/src/consumer/session/SignIn.tsx (`hasTerms`); apps/mobile/src/features/onboarding/screens/Name.tsx (`readTerms`) | Someone stopped at the name step from before terms records is not asked there, and has no record until the next sign-in. | minor |
| pxagreed check, #3 | `.review/pxagreed-chk.md`; apps/mobile/src/features/onboarding/screens/Code.tsx; apps/web/src/consumer/session/SignIn.tsx | An account waiting to be deleted is not asked about the terms when it signs in and is then kept, until the sign-in after. | minor |
| pxagreed check, #4 | `.review/pxagreed-chk.md`; apps/web/app/(guest)/_components/SignIn.tsx | A full account that signs in on a plan link is not asked about the terms there. | minor |
| pxagreed check, #5 | `.review/pxagreed-chk.md`; apps/api/src/modules/auth/sessions.ts (`startSession`) | A failed read of the terms records stops every sign-in, so the database step must go out before the API. | minor |
| pxagreed check, #6 | `.review/pxagreed-chk.md`; web page size (/plans/…) | The biggest web page was at 299.3 KB of 300 at the check: 0.7 KB left. | minor |
| pfgapm check, #1 | `.review/pfgapm-chk.md`; apps/mobile/src/features/plan/screens/Vote.tsx (`countsKnown`) | On a cancelled or expired plan the phone tells someone who did not vote "0 of 3 voted", though people did vote. The API sends that person no counts, and the screen reads this as nobody voted. | minor |
| Android keyboard repair, 24 Dec 2026 | packages/ui-native/src/v2/sheetFrame.tsx | Sheets over the keyboard, in light, dark and large text: seen on a pretend Android phone, 25 Dec 2026; the report is kept outside this repository. A real phone is still to come. | to look at |
| Android keyboard repair, 24 Dec 2026 | packages/ui-native/src/v2/sheetFrame.tsx | A field low in a long sheet: not seen whether it stays in view when the keyboard comes. | to look at |
| Android keyboard repair, 24 Dec 2026 | packages/ui-native/src/v2/sheetFrame.tsx | With the keyboard open, the first tap on a button in a sheet probably only closes the keyboard. Older than this change. | minor |
| Android keyboard repair, 24 Dec 2026 | packages/ui-native/src/v2/keyboardRoom.ts | Android before 16, where the window may shrink by itself: no double gap by reading the code, not seen on a phone. | to look at |
| phone look walk, 25 Dec 2026 | apps/mobile | Changing light and dark while the app is open leaves the strip under Android's buttons in the old colour until a restart. Seen on a pretend Android phone, 25 Dec 2026; the report is kept outside this repository. | minor |
| phone look walk, 25 Dec 2026 | apps/mobile/src/features/tonight | The page Today keeps its scroll place when another person signs in on the same phone. Nothing of the first person shows. Seen on a pretend Android phone, 25 Dec 2026; the report is kept outside this repository. By reading, the code starts the page afresh; to be looked at on a real phone. | minor |
| phone look walk, 25 Dec 2026 | packages/ui-native/src/v2/sheetFrame.tsx | A sheet lifts about half a second after the keyboard, and the Ask box moves once. Seen on a pretend Android phone, 25 Dec 2026; the report is kept outside this repository. | minor |
| phone look walk, 25 Dec 2026 | apps/mobile | Not covered by any walk yet: a person's pictures, iPhone, a real phone, notifications, a real talk with Tilly, a new party. The walk was on a pretend Android phone, 25 Dec 2026; the report is kept outside this repository. | to look at |
| pxlook2 check, #4 | `.review/pxlook2-r1.md`; packages/ui-native/src/v2/tilly.tsx | With 2 times text on a small phone, the "Ask Tilly" field may need a scroll to be seen. | to look at |
| pxlook2 check, #7 | `.review/pxlook2-r1.md`; apps/mobile/src/features/tonight/today/TodayRows.tsx | With 2 times text, Today moves down 8 points when its time chips arrive. | minor |
| pxbookwords check, #5 | `.review/pxbookwords-r1.md`; packages/ui-native/src/v2/keyboardRoom.ts | On an iPhone a sheet makes no room for the keyboard: from the code, a button at its end can lie under the keyboard until return is pressed. To be looked at on an iPhone. Older than that change. | minor |
| pxsheetfix | `.handover/pxsheetfix.md`; apps/mobile/src/features/plan/booking/Sheet.tsx | With the booking switch on, the booking panel of a place with no number still says to call or message them. To be put right before that switch goes on. | minor |
| pxbookwords check, #9 | `.review/pxbookwords-r1.md`; apps/mobile/src/features/ask/anywhere/context.ts | Two ready-made questions speak of booking. They are not shown today. Take their words from `plan/booking/words.ts` before they are shown with the booking switch off. | minor |
| pxsheetfix check, #4 | `.review/pxsheetfix-r1.md`; apps/mobile/src/features/plan/booking/Sheet.tsx | With the booking switch off and a place we hold no record of, the booking panel still speaks of calling or messaging it, with no number and no button to do so. | minor |
| pxvenue2 round 1, #6 | `.review/pxvenue2-r1.md`; apps/web/app/(venue)/_lib/session.tsx (the effect that calls `clearDrafts`) | A tab that is outside the venue pages keeps its unsent claim after a sign-out elsewhere, until a venue page opens in it. Then it goes. No page shows it to the next person. | low |
| pxvenue2 round 1, #6 | docs/legal/06-cookie-note.md | The note does not name the unsent claim in the tab's session storage, or say when it goes. | low |

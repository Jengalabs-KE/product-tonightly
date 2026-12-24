# pwfix-chk-l: one check of the two venue fixes

Checked: main `232fbb6` + pwfix-venueweb `5eaacbd` + pwfix-venueterms `ec8f096`, merged here as `27b7015`.

**Blockers: 0. Majors: 0. Minors: 6.**
**Tests: pass**

The walk report `.review/pwalk13-r1.md` is not on main. I read it on the walk's own branch (`16adb55`).

## The merge

- No text clash. Only `ClaimFlow.tsx` was changed by both. Git joined it by itself, and I read the result: the expiry day and the closed terms step are both there.
- No clash in meaning. The day on the code still shows for people whose claim was filed before the terms were closed.
- main had not moved past `232fbb6`.

## What was asked, and what I saw

Seen in a real browser at phone width, with the production build, the real API and a local database of made-up places. The probe script is not committed.

| Asked | Result |
|---|---|
| M1, changes show | Yes. "Closed for now", saved, then "View your public page": it shows at once. The page was in the cache before the save. |
| M1, words when the refresh fails | Yes: "Saved. It can take up to 10 minutes to show on your public page." One old sentence disagrees (N1). |
| Only the venue's team can refresh the page | Yes. Stranger 403, signed out 401, bad token 401, and the page stayed as it was. |
| M2, the code's day shows | Yes: "The code works until Thursday 31 December, 3:46." |
| M4, replies show | Yes, on the next visit. A reply taken down is gone on the next visit too. |
| Replies leak nothing hidden | Yes, on a fresh page. The replies on a friends-only Take, a held Take and a deleted Take are not in the page or its data. No staff id, reply id or edit time is in the page. Code typed in a reply shows as plain text. See N3 for the cache. |
| M3, no path accepts the draft terms, on the server | Yes. Both claim routes refuse with 409 and the line, for all three methods, and nothing is filed. A direct write to the claims table is refused by the database. See N2. |
| M3, no path accepts them on a page | Yes. Terms page, claim flow, "Claim this page" on the web, and the phone's sheet (by its tests) have no tick box and no send button. A half-done claim saved at the last step comes back to the closed step. |
| The line shows, word for word | Yes, in all four places. |
| No legal words added | Yes. Only "Draft." and the line. `docs/legal/`, `terms.ts` and `terms-full.ts` are unchanged. |
| Nothing else venues need is broken | Yes for what I ran: saves, "Still right", replies, turning booking requests on, and finishing a claim from before the switch. |

The server test is real: with the two guard lines taken out, both of its tests fail (`expected 201 to be 409`). I put the lines back.

## Minors

- **N1. "Guests see it at once" stays on the card when the refresh fails.** The card then says "at once" at the top and "up to 10 minutes" below.
  `apps/web/app/(venue)/_components/listing/HoursCard.tsx:116`. Fix: drop "at once" from the sentence.
- **N2. Turning booking requests on still writes the draft's version in the record.** `PUT /venues/:placeId/whatsapp` takes `termsVersion` and stores
  `venue_claims:<id>:terms:VT-1` as the proof of the opt-in, with today's date. `apps/api/src/modules/whatsapp/routes.ts:233` and `:245`.
  I do not count it as accepting the terms: only the team of a venue already claimed can reach it, the screen asks only about booking requests, and the claim's own
  record does not change. But the record could later be read as agreement to the draft. Fix: store the version of the booking question instead.
  Do not close the route: venues need it. **If the founder wants no new record to name the draft at all, treat this as a major.**
- **N3. A Take hidden after the page was cached stays there with its reply for 5 minutes or a little more.** For Takes this was so before. For replies it is new,
  because they now show here. The new refresh is called only by the venue, not when our team hides a Take or removes a reply.
  `apps/web/app/(consumer)/_lib/takes.ts:211`.
- **N4. "We will write to you", but nothing notes who asked.** A refused owner files nothing, so there is no list to write to. The line is the founder's; it needs a way to keep it.
- **N5. The owner learns it late, and can lose an old claim.** The claim still opens with "Is this your place?", asks for proof and a name, and only then says the terms are not final.
  Someone with a claim from before can also press "Withdraw claim" and then cannot claim again; nothing warns them.
- **N6. Two browser runs will fail until the switch is on:** `f03-report-claim.spec.ts` (claim part) and `_e2e/f10.mjs`. Both press the accept box. Read, not run.

## Tests

Only changed files and their neighbours. The full suite was not run, as the brief says.

- API, claims and booking requests on WhatsApp (venue-terms, routes, review-fixes, order-and-crash, plan-flow): `Test Files  5 passed (5)`, `Tests  48 passed (48)`
- API, listings, venue listing, place photos, venue rules and guard, route table: `Test Files  6 passed (6)`, `Tests  165 passed (165)`
- API, Takes and replies (social, takes, moderation, text-hold): `Test Files  4 passed (4)`, `Tests  102 passed (102)`
- Web, venue pages, place page, refresh route, legal links: `Test Files  24 passed (24)`, `Tests  318 passed (318)`
- Phone, `reportClaim`: `Test Files  1 passed (1)`, `Tests  14 passed (14)`
- Contracts, `listings`: `Test Files  1 passed (1)`, `Tests  11 passed (11)`
- Type checks (contracts, api, web, mobile): no errors. Lint on the changed folders: no findings.
- Web first-screen check: `First screens: 62 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 297.2 KB.`

## Not checked

- The phone on a real phone or simulator.
- More than one web server. The refresh clears only the server that answers. Staging runs one, so it holds there. If production runs several, the others stay old for up to 10 minutes while the venue reads "live now".
- The 10 and 5 minute limits themselves: I did not wait them out.

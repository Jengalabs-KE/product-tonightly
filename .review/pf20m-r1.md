Round: 1
Findings: 9
Blockers: 0
Majors: 2
Minors: 7
Tests: pass (the changed tests and every type check). Lint fails: finding 2.

# pf20m: first review of screen claims U25 to U67

Reviewed: the build branch at `b19859971`. It starts at pf20's third fix, `5a970c9ce`. Only its own work was read: the 25 commits after the merge `8424c39b2` (154 files), and how that merge settled its conflicts. `main` was not merged again. pf20's own open findings are not counted.
Reviewer: a session that did not write this code. Model and effort as named in the brief (effort high). Report only, nothing fixed. Made-up data only.

In short: the words on the screens are right for nearly every claim. Two things must be fixed before landing. The "How was it?" ask now disappears from Activity at 9pm on the day it is sent, and two leftover imports make the project's own check fail. Both fixes are a line or two.

## Findings

1. [major, new with this branch] `services/notify/src/api.ts:142`. **"How was it?" disappears from Activity at 9pm on the day it is sent.** The new filter hides every message past its `expiresAt`. For the review ask (`review_nudge`, `producers.ts:151`) that time only says when to stop trying to deliver it: 9pm the same day. The words do not go out of date.
   - How to trigger: go out on Saturday, get "How was it?" on Sunday at 10am, leave it, open Activity on Sunday night. Proved on the test database with the real producer: listed at 8:59pm, gone at 9:01pm, still gone the next morning.
   - Why major: it reaches everyone after every plan. Before this branch the ask waited under "Needs you" until it was opened. We count visits reviewed within 3 days, and this removes the reminder after 11 hours. The hand-over does not mention it. A person can still write a Take from the place.
   - Smallest fix: leave `review_nudge` out of the filter, and add it to the new test in `dry-run-api.test.ts` as a message that stays. The other types with an expiry (reminders, a seat offer, ideas, freed tables) do go out of date and are right to go. Not tried.

2. [major, new with this branch] `packages/contracts/src/data-rules.ts:4` and `services/agents/src/suggest/agent.ts:29`. **Lint fails in two packages.** `MONTHS` and `formatKes` are imported and not used.
   - Why major: no person sees it, but the check every session runs before a push (`turbo run lint typecheck test`) stops on it. After landing it would stop for everyone who touches `contracts` or `agents`. The hand-over lists type checks and tests, and does not say that lint was not run.
   - Smallest fix: delete the two names. Lint is clean in the other seven packages this branch touches.

3. [minor] `services/whatsapp/src/templates/catalogue.ts:245`, `services/whatsapp/meta/TEMPLATES.md:290`. **U53 is fixed for push only.** The WhatsApp message still says "Ideas for Saturday with…", and the ideas can be for Friday or Sunday. The claims list names both channels. The hand-over marks U53 done and does not say this.
   - Not a major because WhatsApp ideas are switched off until the template is approved. Change the words before the template is sent for approval; later means a second approval.
   - Smallest fix: "Ideas for this weekend with {{1}}" in both files.

4. [minor] `services/agents/src/suggest/agent.ts:206`, `packages/ranking/src/engine/suggest.ts:300`, `apps/mobile/src/features/explore/hub/words.ts:166` and `:173`. **U48 is not done everywhere.** Plan picks can still say "everyone within 30 min", which the claims list names (row 110). Distances still read "3.2 km" and "3 km away". The hand-over says "about" stands before travel times and distances; it stands before minutes only. By reading.
   - Smallest fix: "everyone within about 30 min". Either add "about" to distances, or correct the hand-over.

5. [minor] `services/agents/src/suggest/agent.ts:192`. **U42: "trending this week" is still saved on a pick for good.** The filter drops hours, start times and prices. It keeps "trending this week" and "2 friends saved it", which also change. By reading.
   - Smallest fix: add "trending" to the filter. The friends count can stay if Nilay is happy with it.

6. [minor] `apps/site/src/pages/terms/index.astro:52`. **U60: the public site's terms page still says "data we buy".** The hand-over says there is none on the site, and lists only the venue terms for Nilay. `docs/legal/01`, `02` and `03` say it too.
   - Smallest fix: add the site terms and the three legal documents to question 3 for Nilay. It is legal text, so do not change it without him.

7. [minor] `apps/mobile/src/features/explore/FeedScreen.tsx:35` and `apps/mobile/src/features/tonight/TonightScreen.tsx:175`. **Two old lines are left on the phone.** The "Trending this week" page (`/explore?feed=trending`; I found no button that opens it) shows no count time and is not called old (U29, row 9 names this line). The signed-out Seen tab still says "See where friends went." (U62; the Seen page itself was changed). By reading.
   - Smallest fix: use `trendingHead` on the first, and "See your friends' Takes." on the second.

8. [minor] `services/agents/src/finder/answer.ts:149`, `apps/web/app/(consumer)/search/model.ts:303`, `apps/web/app/(consumer)/explore/model.ts:182`, `apps/mobile/src/features/explore/hub/cards.ts:185`. **"Seen in a source 3 Dec" never shows the year.** A listing last seen in December 2025 reads as this month. U55 fixed this for Takes, and `pastDay` and `listedLine` do it right. The date is also written out four times in the same way.
   - Smallest fix: one shared helper in `data-dates.ts`, with the year when it is not this year.

9. [minor] `apps/admin/test/unit/screen-claims.test.ts`, `apps/web/app/(venue)/_tests/screen-claims.test.ts`, `apps/site/tests/screen-claims.test.ts`. **The tests for U56 to U61, U66 and U67 read the source file, not the page.** They stay green if the words are in a comment or in a part that is never drawn. Finding 6 shows the gap: the test looks at the privacy page and not at the terms.
   - Smallest fix: draw the part and read its text, as the plan page tests do. It can wait.

## The claims, one by one

| Claims | Result |
| --- | --- |
| U26 to U28, U30, U32 to U41, U43 to U47, U49 to U52, U55 to U59, U61, U63 to U67 | Done as the claims list asks, apart from the missing year (finding 8) and the tests (finding 9) |
| U25 | pf20's work, not reviewed here |
| U29, U42, U48, U53, U60, U62 | Done in part: findings 7, 5, 4, 3, 6 and 7 |
| U31 | Words done. When a listing counts as old waits for Nilay, as the hand-over says |
| U54 | Done, but it hides one message too many: finding 1 |

The five questions the hand-over puts to Nilay are fair, and nothing was decided for him.

## The merge inside the branch

Right. The conflicts in code were settled by keeping both sides, and the server's one count of who is coming (`coming`) is used everywhere in place of pf20's `going`. The WhatsApp runtime keeps `main`'s outbox and pf20's rule that no made-up place is offered. The browser journey tests now expect guests to be counted, as pf20's last review asked. The journey itself was not run.

## What was run

| Check | Result |
| --- | --- |
| Type checks: contracts, huddle-engine, agents, notify, API, admin, web, phone, site | clean |
| Lint, the same nine | contracts and agents fail (finding 2), seven clean |
| contracts, all | `Tests 349 passed (349)` |
| huddle-engine, all | `Tests 239 passed (239)` |
| agents, all | `Tests 4 failed | 2217 passed (2221)`: see below |
| notify, templates | `Tests 29 passed (29)` |
| notify, the 3 changed database files | `Tests 54 passed (54)` |
| API: screen-claims, trending | `Tests 17 passed (17)` |
| API: takes | `Tests 34 passed (34)` |
| API: source-label | `Tests 2 passed (2)` |
| admin unit | `Tests 108 passed (108)` |
| site | `tests 27, pass 27, fail 0` |
| web, all | `Tests 2122 passed (2122)` |
| phone, all | `Tests 1 failed | 1916 passed | 2 skipped (1919)`: see below |
| web build and first-screen check, from a fresh build | `61 measured, 0 over 300.0 KB; biggest … 299.2 KB` |

Failures not counted against this branch:

- The 4 agents failures are all in `cost-map.test.ts`: `apps/api/src/lib/limits.ts` is not in the cost map. That file, the map and the check script are the same as on `main` at `bb73ac4fc`, the last commit merged here. This was read from the files, not run on `main`.
- The phone failure is one voice-note test in the Take composer, a file this branch does not change. It failed while other suites ran at the same time. Its file passes alone (`Tests 50 passed (50)`).

Not run: the browser journey, the Playwright specs, the API's full suite, a real phone, and a trial merge with today's `main` (the brief says not to merge it).

## Before landing

- Fix findings 1 and 2. Finding 3 is best done in the same go.
- pf20 must land first. Its last review (`pf20-c2`) found 2 majors of its own; I did not check whether they are fixed since.
- The plan page has 0.8 KB left under its 300 KB limit. The next change to it will need room.

Verdict: not ready to land. Fix the 2 majors, then a short check.

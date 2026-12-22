Round: 1
Findings: 11
Blockers: 0
Majors: 5

Reviewed: the pf20-fix1 branch at `5fd60b79` on a local merge with `origin/main` at `71d9a0ed` (clean merge, not pushed). 125 files.
Reviewer: a fresh session that did not write this code. Model opus, effort high. Report only, nothing fixed.

## Findings

1. [major] M3 and M4, phone. `apps/mobile/src/shell/storeBuild.ts:9`, used by `features/explore/v3/flag.ts:10` and `features/plan/data/bookingPort.tsx:18`. **The phone gate fails open when its setting is missing or misspelt.** Made-up content is blocked only when `EXPO_PUBLIC_STORE_BUILD` is exactly `1`. Any other value counts as "not a store build". The web gate does the opposite, and is right.
   - How to trigger: build a release app with `EXPO_PUBLIC_EXPLORE_V3=1` or `EXPO_PUBLIC_BOOKING_TEST_MODE=1`, and the store setting missing or set to `true`. Proved with a throwaway test: with the setting missing, `true`, `yes` or `production`, made-up Explore is on and pretend venue answers are on. Only `1` turns them off.
   - It is not only a typo: `pnpm build:android:aab` (`apps/mobile/package.json`, README "Path A") makes the bundle type the Play Store takes and never sets the marker.
   - What limits it: it needs a second setting to be on too. The `production` profile in `eas.json` sets the marker, and a test pins that. The screens carry "Example data" or "Test mode".
   - Smallest fix: turn it round. Show made-up content only in a dev build (`__DEV__`) or when an explicit preview marker is exactly right. Missing or unknown means blocked. Test missing, `true` and a misspelling.

2. [major] U2, web night page. `apps/web/app/(consumer)/night/_night/NightView.tsx:45`, `night/_night/card.ts:221`. **A cancelled event looks normal, and the page tells people to leave for it.** The web night page never reads the event's status. The phone Night was fixed; the web one was missed. Row 39 of the audit covers phone, web and guest.
   - How to trigger: lock a plan on an event, set the event to `cancelled`, open `/night/<plan>` 40 minutes before. Proved by drawing the page: "Jazz Night 7pm · 3 going · 1 maybe Leave now. Starts in 40 min. Leave now: directions". The word "cancelled" is nowhere on the page.
   - Smallest fix: carry `eventStatus` from the winning suggestion into the web card. Show the same warning as the phone, and drop the clock line and "Leave now" when the event is cancelled or postponed.

3. [major] U2, reminders. `services/notify/src/producers.ts:58-69`, words in `services/notify/src/templates.ts:319-332`. **The push reminder for a called-off event still goes out.** The query looks at the plan's status only, never at the winning event's. The delivery check does not look either. This branch rewrote these very words (U21) to "X at 8pm. Time to get ready.".
   - How to trigger: a locked plan whose winning event is `cancelled`, 44 minutes before the start. Proved on the test database: one `plan_reminder` / `leave_now` row is queued for the member.
   - Smallest fix: leave out plans whose winning event is cancelled or postponed, and check again at delivery. Better for people: send "X was cancelled. Check your plan." instead.

4. [major] U2, headlines. **"It's on" still stands over an event that is off.** `apps/web/app/(guest)/_components/guest/GuestApp.tsx:283-294`, `apps/web/src/consumer/plan/Decided.tsx:163-168`, `apps/web/app/(guest)/_components/plan/ItsOn.tsx:109-117`, `apps/mobile/src/features/plan/screens/Result.tsx:63`.
   - The guest link is the worst: a green tick, a large "It's on." and "Amani locked the plan.". "Cancelled" is only the first word of a small grey line under the name. The other three show a clear warning, but under the same "It's on".
   - How to trigger: lock a plan on an event, set it to `cancelled`, open the guest link. Read in the code; the API part is covered by the branch's own test.
   - Smallest fix: when the event is cancelled or postponed, change the headline ("This event was cancelled"), drop the tick, and show the warning box on the guest link too. The guest card needs the status as its own field, not only inside `meta`.

5. [major] U17, table size. `apps/web/src/consumer/plan/Decided.tsx:144-147,209,212`, `apps/web/src/consumer/plan/SelfBooking.tsx:67`, `apps/mobile/src/features/plan/booking/PlanForm.tsx:23,31`, `apps/web/src/consumer/plan/PlanHeader.tsx`. **Guests who are in are not counted, so the message to the venue asks for too few seats.** The count uses `plan.members`. Guests from the link, and guests the organiser added by name, live in another table and are not in that list.
   - How to trigger: an organiser and four guests who are all in. Proved on the test database: the plan view holds 1 member, so the web text is "could we book a table for 1", with 4 guests in.
   - `main` missed guests too. But this row promises "Table sizes follow", the number now goes to a venue as the count of people who said yes, and guests are a main path.
   - Smallest fix: always send the going count with the plan. `goingCount` in `apps/api/src/modules/plans/seats.ts:111` already adds both, but it is only sent when the plan has a seat limit. Use it for the table size, "N coming" and "N going".

6. [minor] Migration number. `supabase/migrations/20261222160000_pf20_01_*.sql`. The unlanded pfgaps-fix1 and pl2-pu2-fix1 branches use `20261222160000` too. Whichever lands second must be renumbered. See "Migrations" below.

7. [minor] U12, `services/agents/src/finder/extract.ts:96-131`. The check asks only whether the number or weekday is somewhere on the page. A "2026" in a date can back a price of KSh 2,026, and any "Friday" can back a wrong date that is a Friday. Better than before, but not proof. Fix: ask for a money word (KSh, KES, `/=`) near the number, and prefer the full date when the page has one.

8. [minor] U8, `apps/api/src/modules/pitches/routes.ts:244`. The reply to "suggest this" does not pass through `withFactsNow`. A suggestion just added shows the warnings of that moment, without the "Sold out" word in `flags`, until the list is read again. `eventStatus` is right. Fix: run the reply through the same step.

9. [minor] U24, `private.b30_nightly()` (`20261202150000_b30_01_takes_trust.sql:488`). Three things to write down:
   - A check can live almost 8 days, because the job runs once a night. "Kept 7 days" is then slightly wrong. Fix: delete at 6 days, or run it more often.
   - This is the first time the whole job runs. It also deletes view signals older than 90 days and moderation notices older than 3 years, and works out trust and weights again for everyone. The hand-over names only visit checks.
   - `private.place_in_use` (`20261212480000_ps202_one_record.sql:43`) counts a visit check as "in use". After 7 days a place with nothing else can be merged by the automatic merge. That looks harmless.

10. [minor] First screens. `/plans/<id>/booking` is 299.3 KB of 300. The next small addition fails the check. The fix for finding 5 touches this page.

11. [minor] Test timing. `apps/api/test/cost-map.test.ts` failed once here, on a 5-second limit, with four suites running at once. It passed alone. Fix: give its slow cases a longer limit.

## M1 to M4

| Row | Verdict | Why |
| --- | --- | --- |
| M1 | True | The block sits below every setting. A connection counts as real unless it says it is the in-memory stand-in. Lists given to it are filtered, and saved plans lose invented places before any message or timer runs. |
| M2 | True | Example data shows only when `TONIGHTLY_ENV` is exactly `local`, `test` or `staging`. Missing or misspelt means no. |
| M3 | Web true, phone not | Web: `/trending`, `/sources` and `/u1` use the M2 guard and read the address on each visit, so nothing is baked in at build time. Phone: finding 1. |
| M4 | Mostly true | "More like this" falls back to made-up places only in a dev build. Pretend venue answers: finding 1. |

## U1 to U24

| Row | Verdict |
| --- | --- |
| U1 | True |
| U2 | **Not true everywhere**: findings 2, 3 and 4. Vote cards, the web, app and guest plan pages, and the phone Night do say it. |
| U3 to U7 | True. The new `verified_at` field is the only change in `ranking.place_display`. |
| U8 | True, and safe. The warnings are worked out with no members in the sum, so only hours and group size can come out. The two warnings from personal needs stay as stored, in words that name nobody. Finding 8 is an edge. |
| U9, U10 | True |
| U11 | True. Cancelled, sold-out, moved, postponed and started events are dropped from every answer, saved or fresh. "Checked" is worked out again. |
| U12 | True as written, loose at the edges: finding 7 |
| U13 to U16 | True |
| U17 | Maybe and invited are told apart, true. **Table size wrong with guests**: finding 5. After a plan moves, everyone is "invited" again, so the size starts at 1 until people answer. |
| U18 to U22 | True. U21's words are right, but see finding 3 for when they are sent. |
| U23 | True. Only the person's own rows are cleared. It runs only when a personalisation answer is written, and only when the latest one is not a yes. Other consents do not set it off. |
| U24 | True, with the notes in finding 9. |

## U23 and U24: can they wipe someone else's data?

No path found.
- `private.clear_taste` updates and deletes by that one `user_id`. No app role can call it.
- The one-time clean-up needs a real personalisation answer on record, and the latest must be a no. People who were never asked keep their taste picks.
- The embeddings job checks consent before it writes, so it does not fill the profile again.
- The nightly job deletes by age only.

## Migrations

- `20261222160000` only has to run after `b25_02` (it replaces `ranking.place_display`). `20261222160100` only has to run after `b09`, `b25_03`, `b25_04`, `b30_01` and `pex_07`.
- The two do not depend on each other, on their exact numbers, or on the other unlanded branches. Both can move to any free later number. Keep both numbers unique.
- Nothing else checked uses `20261222160100`.
- Extra grants: none. Both new or replaced private functions are closed to every app role. `create or replace` keeps the old rights on `place_display`.

## What broke nearby

- **Old apps, new API:** fine. New fields are optional. Old phones show "Cancelled" because it comes first in `flags`.
- **New app, old API:** fine. With no `verified_at` it says "usually", the safe side.
- **Old worker, new job row:** fine. It takes only jobs it knows, so the row waits.
- **First screens:** 57 measured, 0 over 300 KB. Biggest 299.3 KB (finding 10).

Tests: pass

Everything the branch changed passes. Three failures are not from this branch, and are listed under the table.

| Suite | Result |
| --- | --- |
| Database (pgTAP) | Result: PASS |
| contracts | Tests 278 passed (278) |
| huddle-engine | Tests 238 passed (238) |
| ranking | Tests 345 passed (345) |
| ranking, database | Tests 136 passed (136) |
| ranking, SQL | 299 checks, 2 failed (known) |
| notify | Tests 268 passed (268) |
| notify, database | Tests 96 passed (96), 95 of theirs and 1 throwaway of mine |
| whatsapp | Tests 846 passed (846) |
| agents | Tests 2183 passed (2183) |
| API, half 1 | Tests 606 passed, 6 expected fail (612) |
| API, half 2 | Tests 1 failed, 770 passed, 4 expected fail (775); the failed one passes alone |
| API takes, database | Tests 130 passed (130) |
| API WhatsApp, database | Tests 51 passed (51) |
| API ask, database | Tests 1 failed, 91 passed (92) (known) |
| web, halves 1 and 2 | Tests 877 passed (877); Tests 853 passed (853) |
| phone, halves 1 and 2 | Tests 725 passed (725); Tests 992 passed, 2 skipped (994) |
| First screens | Budget kept, 57 measured |
| Types and lint | no errors in contracts, huddle-engine, ranking, notify, whatsapp, agents, api, web, mobile |

Failures not from this branch:
- `ask/test/level1.test.ts` (free hosts at their limit): run on `main` here, fails the same way.
- `b25_001_rights_test.sql`, checks 3 and 14: the same two are named as known in `.handover/pdgtr-build.md`. Not run on `main` here.
- `cost-map.test.ts`: finding 11.

Not run: a real phone, a real WhatsApp number, the browser tests in `e2e/`, GitHub Actions. The packages were built one by one, because the build runner cannot start in this container.

Verdict: not ready to land. Fix findings 1 to 5, then a second round on those. No blocker: no data loss, no private need shown, no wrong person's data touched. Finding 6 is for whoever lands it.

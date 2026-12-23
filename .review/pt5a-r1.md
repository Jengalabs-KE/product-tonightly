# Review of pt5a, round 1

Round: 1
Findings: 8
Blockers: 0
Majors: 1

1. [major] apps/api/src/modules/weekly/summary.ts:78 The small-group rule can be got round: a reader can work out an exact count of 1 to 4 from the page or the file. Each list is checked alone, and a list whose total is itself small is not checked at all. (a) 4 plans, one each of Simply decide, full vote and I decide on, and one stopped: every row reads "fewer than 5", but three ways of at least 1, plus at least 1 stopped, in a total of at most 4, leaves only 1, 1, 1 and 1. This is the size of the first test. (b) 6 plans, 5 on and 1 stopped (the hand-over's own example): both read "held back", which with 6 started only happens for 5 and 1, and the "All" typical time is shown, so 5 were on and exactly 1 stopped. (c) 14 plans, 4 stopped, one at each step: four "fewer than 5" rows in a total under 5 are 1 each. (d) 6 plans, one with a guest: "Plans with a guest" reads "held back" while "People who joined as guests" reads "fewer than 5", so exactly 1 plan had a guest. Suggested fix: decide by the total, not by the values. Show no breakdown under a total below 5; show reached and stopped only from a fixed number of plans started (for example 10), and "held back" for every week under it; show a typical time and "Plans with a guest" only where the count behind them is shown as a number. Then test the whole answer, not one list: group every small week by what it shows and fail if a count of 1 to 4 has only one possible value.
2. [minor] apps/api/test/weekly/rules.test.ts:55 The rule's test skips every total under 5 (`if (total < SMALL) continue`) and checks one list at a time, so it cannot see finding 1, yet the hand-over reads it as proof that "a small number can never be pinned to one value". No made-up week in the database test reads "held back" either. Suggested fix: the whole-answer test in finding 1, and one made-up week with a held-back number.
3. [minor] apps/api/src/modules/weekly/summary.ts:189 A one-place RSVP plan is locked in the same transaction that makes it (apps/api/src/modules/plans/routes.ts, "shape D is locked the moment it is shared"), so its time to "It's on" is always 0 minutes and it always counts as reached, even if no friend answers. Those zeros go into the "All" typical time and "Under 1 hour": 5 Simply decide plans of 3 hours and 6 RSVP plans would read "All: 0 min". The made-up week gives its RSVP plans 50 and 200 minutes, which the app cannot produce. Minor because no app or web screen starts an RSVP plan today, only the API. Suggested fix: leave RSVP plans out of the "All" typical time and the time table, and say on the page that they are on from the start.
4. [minor] apps/api/src/modules/weekly/read.ts:41 A friend waiting for the organiser's approval counts as "a friend answered" if they are a member, but not if they are a guest: the two member checks lack `join_approved`, the guest checks have it. The same stopped plan lands in a different row. Suggested fix: add `m.join_approved` to both member checks.
5. [minor] apps/api/test/weekly/made-up-week.ts:55 "Every number matches" does not cover all the numbers: no plan in the list has `place: false`, so "a friend answered, but the plan had no place" is only ever checked as 0; "over 3 days" is also only checked as 0, and no guest votes. Suggested fix: add a plan for each, with the answers counted by hand first.
6. [minor] apps/api/src/modules/admin/index.ts:112 A week that has not ended can be opened again and again, so a number that goes from "fewer than 5" to 5 shows it was 4 a moment before, and each new plan can be followed. Two different weeks give nothing away. Suggested fix: serve ended weeks only, or have Nilay accept it.
7. [low] apps/api/src/modules/weekly/summary.ts:126 With exactly 5 plans the typical time is one organiser's own time to the minute, the thing the comment above it says the rule prevents. Suggested fix: round it (for example to 15 minutes), or word the comment to match.
8. [minor] apps/api/src/modules/weekly/read.ts:32 "People who joined as guests" counts only `plan_guests`. A person with a guest account (`users.kind = 'guest'`) joins as a row in `plan_members`, so they count as 0 guests. Two ways lead there: joining by WhatsApp, which is not live yet, and the older phone-and-code page, which the web link uses only when the API does not know the guest route. Suggested fix: count approved members whose account is a guest account too, or say on the page that they are left out.

Tests: pass
Verdict: fix needed

## Tests run

On the branch as it is, through the heavy gate, with this review's own database (since dropped):

- API, `test/weekly/made-up-week.test.ts` and `test/admin`: 3 files, 29 of 29 pass.
- API, `test/weekly/rules.test.ts`, `test/weekly/access.test.ts`, `test/route-table.test.ts`: 3 files, 29 of 29 pass.
- Console, `weekly`, `lib`, `trending` and `categories` unit tests: 4 files, 42 of 42 pass.
- Type check and lint, API and console: 7 of 7 tasks pass. This covers the last wording change.
- Not run: `next build`, the console's database tests, a signed-in visit in a browser, anything on the merged code.

Findings 3, 4 and 8 were also tried through the real API on a private database: an RSVP plan with nobody else on it read 0 minutes and reached; a member waiting for approval read as "a friend answered"; a guest account that joined by the link read as 0 guests.

## Round 1 was earned

- "Done when" is there. Its three parts each have a test; finding 2 says where the third falls short.
- The builder pasted test, type check and lint results, and says which ran before the last wording change.
- The self-check against the brief is there, with known limits.

## How finding 1 was checked

A helper outside the repo ran the branch's own `count()` on every small week and grouped the weeks by the answer shown. A count of 1 to 4 is "worked out" when every week with that answer has the same value.

| Lists compared | Weeks that give a small number away | Of those with 6 plans |
| --- | --- | --- |
| Ways of deciding, and stopped (up to 12 plans) | 245 of 6,187 | 61 of 210 |
| Where the others stopped, and reached (up to 12) | 229 of 6,187 | 61 of 210 |
| Group sizes alone (up to 12) | 113 of 1,819 | 0 of 84 |
| Guests and plans (up to 14) | 70 of 679 | 8 of 28 |

These count each possible week once. They do not say how likely a week is.

The guests row uses made-up plans with 0, 1 or 3 guests only, so part of its count comes from that choice; case (d) does not.

The builder says a small number can be narrowed to "1 or 2". That alone fits the order's words. An exact 1 does not. The privacy document sets no smallest number of its own.

## Checked, no finding

- Access: the API checks the staff gateway, token, active account, role and second factor before any plan is read. The page and the file each check the session again. Ops and founder only.
- No name, number, message, place or id in the answer, the page, the file or the error messages. The query returns none.
- Week edges are Nairobi time. A plan belongs to the week it was started in. Parties are left out.
- Bookings: "asked for" and "confirmed" use the booking log as well as the state now, and every confirmed one is also asked for. Walk-ins and drafts are out.
- Deleted accounts: the page says their plans are gone from the counts.
- The made-up week and answers are in `0ae741cbf`, before the counting code, and have not changed since. The test compares the whole set of counts.
- Against `main` at d826d8c9c: `git merge-tree` finds no conflict. The console's screen list test compares with `SCREENS` itself. The route table test reads the admin table, which has the new route. `main` writes `settings.i_decide` as the count reads it. None of this was run together.
- No GitHub Actions, no secrets, no AI credit, nothing extra built.

Round: 2
Findings: 5
Blockers: 0
Majors: 0
1. [minor] apps/api/src/modules/guest/routes.ts:61 The new join limit lets one person with the link lock everyone else out of that plan. 20 POSTs to `/join` use up the plan's hour, and every real friend then gets 429 for up to an hour. Repeated once more it fills the plan to `max_members` (40) for good: the rows never leave, no route removes a guest, and a link reset does not clear them (the count at routes.ts:61-63 and the full check at routes.ts:65-68 ignore `link_reset_at`). 20 requests an hour is also under any per-address limit that could come back. Before the fix the same script locked the whole site, so this is better, but the plan-level lock-out is new. Suggested fix: count only rows made after `link_reset_at` in both checks, so a link reset is the organiser's way out; add the guest-removal route (already listed as open work); and bring back a per-browser join limit once the API gets an address it can trust.
2. [minor] apps/api/src/lib/http.ts:106 (not changed by the fix; the open half of round 1's finding 1) The `read`, `write` and `vote` class limits on the guest routes are still keyed on the caller address, and the only caller is the guest page's server. So all guests on the whole site share one bucket: 600 reads, 120 writes (join, answer, name) and 120 votes a minute. One script going through the page at two writes a second locks every guest's join, answer and name site-wide, and a busy evening can reach it honestly. The fix removed only the join limit's share of this. Suggested fix: the trusted-address header from the page (the `GUEST_GATEWAY_SECRET` follow-up the fix hand-over names), and key the class limits on it for the guest routes. Do not merge the guest routes to production traffic without it.
3. [minor] apps/api/src/modules/guest/routes.ts:64 An honest group can hit the limit. A plan holds up to 40 people, but only 20 guests can join by link in an hour, and the hour after the link is dropped in the chat is when everyone joins. A friend who joins again from a second browser (no token there) counts again. The 21st friend gets "Too many tries. Wait a little and try again." after one tap, with a fixed retry time of 600 seconds, while the real wait is anything up to 60 minutes. Suggested fix: set the limit at or above `max_members` minus one (39) per hour, or count per hour only above a short burst; give the 429 its own plain message for this case ("This plan is getting a lot of joins. Try again in a few minutes."); work out the retry time from the oldest counted row.
4. [minor] packages/contracts/src/guest.ts:34 The contract comment still says "If the organiser asks to approve joins, the guest is held: their answers are kept but do not count" (lines 34-36). The API now refuses the join with 409 `join_needs_approval`. The comment also does not name the per-plan join limit (429) or that a plan off the group loop is `link_gone`. The fix edited this file (lines 46-47) and left these lines. Also the message "Ask the organiser to add you." (routes.ts:60) names something the organiser cannot do for a friend without the app: no route adds a guest. Suggested fix: update the three rules in the comment; change the message to "This plan needs the organiser's OK. Get the app to join." or add the route.
5. [minor] .handover/plg3g-guest.md:48 Round 1's finding 4 is still open on this branch. The line still says "Rate limits are per address (existing classes plus the join limit) ... the organiser can remove guests", which is now wrong twice. The corrected file exists only on `origin/oracle/plg3g-fix1-mac` (with `.handover/plg3g-fix1.md`); the dbtest part did not copy it. Suggested fix: take both hand-over files from `origin/oracle/plg3g-fix1-mac` at merge.
Tests: not run yet (first write of this report, before any test run)
Verdict: minors only (provisional until the tests have run)

## Round 1's findings: status

- 1 (major, join limit shared by all guests): FIXED for the join limit. Evidence: `routes.ts:55-64` has no address limit any more; it counts `plan_guests` rows of this plan from the last hour after `loadPlan(..., true)` locked the plan row, and throws 429 `rate_limited` at 20. Named test: "21 joins on one plan: the 21st is 429, and a join on another plan still works" (`guest-plans.test.ts:383`). The class limits' shared bucket, also named in round 1's finding 1, is not fixed: finding 2 above.
- 2 (major, held guest could never be approved): FIXED. Evidence: `routes.ts:60` refuses with 409 `join_needs_approval` before the insert at `routes.ts:70`, and the insert now always writes `join_approved = true`. Named test: "a join on an approval-needed plan is refused and writes no guest row" (`guest-plans.test.ts:399`).
- 3 (minor, non-loop plans reachable): fixed. `card.ts:81` in `loadPlan`, which all five routes call first (`routes.ts:50`, `57`, and `asGuest` at `routes.ts:30` for vote, answer and name). Test: "a plan that is not on the group loop answers 404 link_gone for card, join, vote and answer".
- 4 (minor, hand-over claims guest removal): still open here, finding 5 above.
- 5 (low, error codes cast): fixed. `common.ts:58-60`, casts gone from `card.ts:19-20`. Test in `packages/contracts/test/contracts.test.ts`.

## Checked and found right

- Nothing extra in the diff: 6 code files, all inside the guest module, its test and the contracts.
- Concurrent joins: the plan row is locked (`for update of p`) inside one transaction (`db.service` is `sql.begin`), and the count is a new statement after the lock, so two joins at once cannot both be the 20th. (Attack run: see "Attacks re-run" once the tests have run.)
- What the hour counts: every `joined_via = 'link'` row of the plan made in the last hour. That includes guests who then said "out" and guests who joined twice. It does not count members, and a row removed by SQL frees its place.
- A refused join (429 or 409) writes nothing: both throw inside the transaction before the insert.
- App members are not blocked by fake guests: the member join (`plans/routes.ts:308`) counts `plan_members` only.

## Known, not counted (not caused by this fix)

- `main` has its own `apps/api/src/modules/guests` with the same paths. Only one may be merged, and these fixes live in `modules/guest`.
- The analytics test fails on `buzz_label_shown` (an older gap, on `main` too).

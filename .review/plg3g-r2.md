Round: 2
Findings: 5
Blockers: 0
Majors: 0
1. [minor] apps/api/src/modules/guest/routes.ts:61 The new join limit lets one person with the link lock everyone else out of that plan. 20 POSTs to `/join` use up the plan's hour, and every real friend then gets 429 for up to an hour. 19 more an hour later fill the plan to `max_members` (40) for good: the rows never leave, and the organiser has no way out (no route removes a guest, no route resets the link, and the count at routes.ts:61-63 and the full check at routes.ts:65-68 would ignore `link_reset_at` anyway). 20 requests an hour is also under any per-address limit that could come back. Before the fix the same script locked the whole site, so this is better, but the plan-level lock-out is new. Shown by attack A3 below. It needs a hostile person who holds the link, so it is a forged input, not normal use. Suggested fix: count only rows made after `link_reset_at` in both checks, so a link reset becomes the organiser's way out; add the guest-removal route (already listed as open work); bring back a per-browser join limit once the API gets an address it can trust.
2. [minor] apps/api/src/lib/http.ts:106 (not changed by the fix; the open half of round 1's finding 1) The `read`, `write` and `vote` class limits on the guest routes are still keyed on the caller address, and the only caller is the guest page's server. So all guests on the whole site share one bucket: 600 reads, 120 writes (join, answer, name) and 120 votes a minute. One script going through the page at two writes a second locks every guest's join, answer and name on every plan; it does not even need a working link, because the limit is counted before the link is looked up. Shown by attack A4 below. The fix removed only the join limit's share of this; the fix hand-over lists the rest as a follow-up. Suggested fix: the trusted-address header from the page (the `GUEST_GATEWAY_SECRET` follow-up), and key the class limits on it for the guest routes. Do not put real guest traffic on these routes before that lands.
3. [minor] apps/api/src/modules/guest/routes.ts:64 An honest group can hit the limit. A plan holds up to 40 people, but only 20 guests can join by link in an hour, and the hour after the link is dropped in the chat is when everyone joins. A friend who joins again from a second browser (no token there) counts again, and a guest who said "out" still counts. The 21st friend gets "Too many tries. Wait a little and try again." after one tap, with a fixed retry time of 600 seconds, while the real wait is anything up to 60 minutes. Suggested fix: set the limit at `max_members` minus one (39) per hour, or keep 20 but only above a short burst; give this 429 its own plain message ("This plan is getting a lot of joins. Try again in a few minutes."); work out the retry time from the oldest counted row.
4. [minor] packages/contracts/src/guest.ts:34 The contract comment still says "If the organiser asks to approve joins, the guest is held: their answers are kept but do not count" (lines 34-36). The API now refuses the join with 409 `join_needs_approval`. The comment also does not name the per-plan join limit (429) or that a plan off the group loop is `link_gone`. The fix edited this file (lines 46-47) and left these lines. Also the message "Ask the organiser to add you." (routes.ts:60) names something the organiser cannot do for a friend without the app: no route adds a guest. Suggested fix: update the three rules in the comment; change the message to "This plan needs the organiser's OK. Get the app to join." or add the route.
5. [minor] .handover/plg3g-guest.md:48 Round 1's finding 4 is still open on this branch. The line still says "Rate limits are per address (existing classes plus the join limit) ... the organiser can remove guests", which is now wrong twice. The corrected file exists only on `origin/oracle/plg3g-fix1-mac` (with `.handover/plg3g-fix1.md`); the dbtest part did not copy it. Suggested fix: take both hand-over files from `origin/oracle/plg3g-fix1-mac` at merge.
Tests: pass
Verdict: minors only

## Round 1's findings: status

- 1 (major, join limit shared by all guests): FIXED for the join limit. Evidence: `routes.ts:55-64` has no address limit any more; it counts this plan's `plan_guests` rows from the last hour after `loadPlan(..., true)` locked the plan row, and throws 429 `rate_limited` at 20. Named test: "21 joins on one plan: the 21st is 429, and a join on another plan still works" (`guest-plans.test.ts:383`), passed here. Attacks A1 and A2 below. The class limits' shared bucket, also named in round 1's finding 1, is not fixed: finding 2 above.
- 2 (major, held guest could never be approved): FIXED. Evidence: `routes.ts:60` refuses with 409 `join_needs_approval` before the insert at `routes.ts:70`, and the insert now always writes `join_approved = true`. Named test: "a join on an approval-needed plan is refused and writes no guest row" (`guest-plans.test.ts:399`), passed here. Attacks B1 and B2 below.
- 3 (minor, non-loop plans reachable): fixed. `card.ts:81` in `loadPlan`, which all five routes call first (`routes.ts:50`, `57`, and `asGuest` at `routes.ts:30` for vote, answer and name). Test: "a plan that is not on the group loop answers 404 link_gone for card, join, vote and answer", passed here. Attack C1 below.
- 4 (minor, hand-over claims guest removal): still open here, finding 5 above.
- 5 (low, error codes cast): fixed. `common.ts:58-60`, casts gone from `card.ts:19-20`. Test "the typed client reads link_gone and guest_token_invalid as themselves", passed here.

## Tests I ran (3 Dec 2026, on the server, my own database `tonightly_plg3g_rev2`, dropped afterwards)

Branch under test: `origin/oracle/plg3g` at 5ad1aefd. Database built with `apps/api/scripts/test-db.sh` (46 migrations) on the shared local stack; no container started. Every run went through the heavy gate.

- `vitest run test/contract/guest-plans.test.ts test/contract/plans-lifecycle.test.ts` (in `apps/api`): pass.
  "Test Files  2 passed (2) / Tests  44 passed (44)", 49 s.
- `vitest run` (in `packages/contracts`): pass. "Test Files  1 passed (1) / Tests  9 passed (9)".
- Not run, as the brief says: the full suite, lint, typecheck, CI.

## Attacks re-run (a temporary test file against the same database, deleted afterwards, never committed)

"Test Files  1 passed (1) / Tests  7 passed (7)". Each line is what the attack proved.

Major 1, the join limit:
- A1: 30 joins at the same moment, from 30 addresses, on one plan: exactly 20 got 201, 10 got 429, 20 rows were written. A join on another plan then worked. The lock holds under concurrent joins.
- A2: what the hour counts. 20 guests joined and all said "out": the next join is still 429. Rows 59 minutes old still count. One row moved to 61 minutes old frees exactly one place. A row deleted by SQL frees one place.
- A3 (finding 1): one address made 20 joins; a real friend from another address got 429. With the rows aged past the hour, the same address made 19 more; the next join was 409 `plan_full`, and it was still 409 with every row a day old.
- A4 (finding 2): 121 join calls on a made-up link code from one address (standing for the page's server). A join on a real, different plan from that address then got 429 and wrote nothing. The same join from another address worked.

Major 2, approval-needed plans:
- B1: 5 joins at once were all 409 `join_needs_approval`; no guest row was written. Vote, answer and name with a made-up token, and answer with no token, were all 401; no guest vote was written.
- B2: a guest who joined before approval was switched on keeps voting and counting, and sees names. A new join is refused. No row with `join_approved = false` exists. With approval switched off again, joins work.

Minor 3, the loop check:
- C1: `settings.loop` set to another value ('v1'): card, join, vote, answer and name are all 404, with a valid token too. Set back to 'v2', the card reads again.

## Checked and found right

- Nothing extra in the diff: 6 code files, all inside the guest module, its test and the contracts.
- Concurrent joins: the plan row is locked (`for update of p`) inside one transaction (`db.service` is `sql.begin`), and the count is a new statement after the lock, so two joins at once cannot both be the 20th (A1).
- A refused join (429 or 409) writes nothing: both throw inside the transaction before the insert.
- App members are not blocked by fake guests: the member join (`plans/routes.ts:308`) counts `plan_members` only.
- Rules: no secrets, client data or hard-coded paths in the diff; made-up data in the tests; no change to `main`; no workflow touched.

## Known, not counted (not caused by this fix)

- `main` has its own `apps/api/src/modules/guests` with the same paths. Only one may be merged, and these fixes live in `modules/guest`: they must be ported if `main`'s module is kept.
- The analytics test fails on `buzz_label_shown` (an older gap, on `main` too). Not run here.
- Anyone with the link can join as many made-up guests as the limit allows and vote with each. That comes with one-tap joining and is older than this fix; findings 1 and 2 name the limits around it.

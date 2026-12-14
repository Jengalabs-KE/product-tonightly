# pt35b: T35 "Still coming?" on main's ps34 model, DECISIONS #49 (paused 14 Dec at the 97% usage line)

Branch `oracle/sob-pt35b`, from main; main merged up to 88c262d2. `origin/oracle/pt35` is left as history.

## Done
- #49: no "Still coming?" push of its own. The plan reminder (day-before for a plan made ahead, leave-now
  for a same-day plan) carries "Still coming? Yes, no or running late." (services/notify templates).
  `plan_still_coming` type removed; `plan_resize_offer` counted for friend and organiser, `plan_running_late`
  for the organiser (no longer "outside" the cap). The ~2.5 h `reminder` timer only opens the question
  (`openStillComing`, night.ts), sends nothing.
- Open in the app (`loop.stillComing` on the plan view, `stillComing` on the guest card): from about
  2.5 h before the table, or for a member once notify's reminder for this table time was sent or held by
  the cap (exact notify dedupe key).
- Guests answer from their link (`PUT /guest/plans/:linkCode/still-coming`), table
  `plan_guest_still_coming` (migration 20261214120000_pt35b_01_guest_still_coming.sql: RLS on, no policy,
  revoked from public, anon, authenticated; in 001_coverage). A named guest cannot say No.
- Resize offer to the organiser and the co-organiser. Guest Can't on a decided plan offers it too.
- Stale answers dropped on a state change; unclaim, move and guest removal clear guest answers;
  a "No" leaves the T36 seat line and settles seats.
- DECISIONS #49: one implementer's note (for Nilay to confirm) on what "day-of reminder" means.

## Checks (before the last merge of main 88c262d2)
- pgTAP 61 files, 5,294 checks pass; API DB 1,341 pass; notify DB 95 pass; contracts 132, notify 262,
  web guest 229 unit tests pass; typecheck and lint pass for api, contracts, notify. Web typecheck fails
  only on main's SelfBooking.ts / selfBooking.ts casing clash (not this branch).
- Opus review round 1: 2 majors (unclaim, DECISIONS wording), fixed. Round 2: 1 blocker (migration
  version clashed with main's new 20261214110000), fixed by renaming to 20261214120000.

## Where it stopped
- The full check run after merging 88c262d2 (and the "No dropped when waiting in line" fix) was started
  and not read. Next: rerun the throw-away-database checks (`TEST_DB_NAME=tonightly_pt35b_test`,
  `NOTIFY_DB_NAME=tonightly_b24_pt35b`, VITEST_MAX_WORKERS=1, under flock /tmp/mac-heavy.lock), then report.

## Open (minors, for OPEN-ITEMS)
- Answer routes do not refuse an answer before the question is open (open gates the screen only).
- Open from 2.5 h before for plans decided inside 1 h too (old timer asked nothing there).
- Leave-now reminder links to /directions, not the plan page; WhatsApp reminder template has no question.
- A co-organiser's resize offer is usually held by the friend cap of 2.
- `plan_running_late` dedupe key carries the person's id.

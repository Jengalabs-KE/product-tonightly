# Hand-over: plg3g2 rev3 (review round 1, attempt 1)

Status: finished
Model and effort I ran as: opus, effort high
Branch: claude/plg3g2-rev3-a1-8bkcrv
Reviewed: `origin/oracle/plg3g2` at `6df44063`, against `origin/main` at `78d1ac25` (merge base `ad6fffae`).
Report: `.review/plg3g2-r1.md` (Round: 1, written anew; the older reports stay in git history).

## Result

Findings: 18. Blockers: 0. Majors: 1. Tests: pass (targeted). DB tests: pending. Verdict: fix needed.

- Earlier major 1 (reset on a decided plan dropped the head count with no tap): fixed in the API (409 and nothing
  changed without `confirm: true`; the counts match the guest card), but still open for the app. The major of this
  round: the contract has no body or query for the reset, so the typed client cannot send `confirm`. On main every RSVP
  plan is locked from creation, so an organiser whose link leaked cannot reset it through the app once one friend is
  in. Fix suggested: a `query` schema `confirm=true` on the route (no change to `lib/http.ts`), and a test that goes
  through the typed client.
- Earlier major 2 (dead `invited` rows): fixed. Light guests are deleted on a plan not over; votes, Can'ts, slot
  answers and re-pick asks cascade; plan size and join limit freed.
- The four fix1 majors have not come back.
- New minors worth fixing with the major: the DB test of the 409 reads the error body at the wrong level and fails as
  written (finding 2); the 409's "head count goes to X" is wrong when the head count is set by hand (3); the confirm
  is not tied to the numbers shown (4); a confirmed reset logs no `plan_changes` row (5); a reset of a happened plan
  still unclaims names (6); no founder ruling for the tap (7).
- Earlier minors and lows: old 10 closed; the rest still hold (findings 9 to 18).

## Tests

Install, the two package builds, contracts vitest (14 passed), the API no-DB set (12 passed) and both typechecks:
all pass. The four DB test files: NOT RUN (no Supabase CLI or stack here; does not fit the 15-minute cap). They
have never run in any session.

## Files

Only `.review/plg3g2-r1.md` and `.handover/plg3g2-rev3.md`. No code changed. No GitHub Actions. Nothing pushed but
this branch.

## Founder said

Nilay said nothing in this session.

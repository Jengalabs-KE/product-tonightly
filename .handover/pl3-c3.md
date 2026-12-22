# pl3-c3: last short check of the event matching fix

Status: finished

Run as: the model and effort the brief names (effort high). No helpers or sub-sessions.

## What changed

Only two files: `.review/pl3-c3.md` (the review) and this hand-over. No product code was changed.

Result: 5 findings, 0 blockers, 0 majors, 5 minors. Both old majors are closed. Findings 1 and 2 must be
fixed before any partner source is switched on.

## Tests run

In `services/discovery`, on the pl3-fix4 branch at 8c609e0c, offline:

- `tests/test_event_matching.py`: `106 passed, 3 skipped in 0.20s`
- `tests/test_partner.py`: `68 passed in 0.63s`
- `tests/test_partner_feeds.py`: `32 passed, 1 skipped in 0.61s`

## Done when

The brief has no "Done when" list; these are its tasks.

- Both majors closed: yes, each tried with made-up feeds.
- Two different events merged by the new rule, or a moved time lost, in a common case: no. What happens
  after a person answers has gaps (findings 1 and 2).
- A real duplicate is still found: yes. Addresses in other words go to a person (finding 3).
- A hidden listing with nobody told: not found.
- Source off in every city: yes.
- Only the three named test files run: yes.
- `.review/pl3-c3.md` written: yes.

## Known limits

- The tests that need Postgres were skipped. The writer was run with the repository's stand-ins; the
  console and its SQL were read, not run.
- Findings 1 and 2 are graded minor because the source is off and the code behind them is older than
  this fix. If the source were on, both would be majors.
- The assigned branch name does not follow the repository's branch naming rule. The brief said to push
  only there. The orchestrator can rename it on landing.

## Left

- Land pl3-fix4 (the orchestrator).
- Fix findings 1 and 2 before a partner source is switched on. Findings 3 to 5 when convenient.

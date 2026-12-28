# pxwaminor: small WhatsApp fixes

Status: finished
Run as: the mid-size model, effort medium.
Base: origin/main at 27ffd33b4. WhatsApp stays off: no switch, no real message, no key used.

## What changed

1. A 6-letter join code in small letters ("join tcplzj") is now accepted.
   It counts only when the message is JOIN and the code (a trailing "please" is fine).
   "join dinner", "join please" and "join brunch" still do not count as a code.
   (`services/whatsapp/src/flows/scope-guard.ts`)
2. JOIN on a decided plan now says where and when, keeps "Can't make it", and offers no vote.
   - A called-off winning event is said as called off, never "It's on".
   - A plan with no time yet names no time.
   - The place and time are told only after the join is accepted and the app's own plan view
     shows the plan to that person. Otherwise the reply says to open the app.
   - Refused people and people still waiting get the same reply as before.
   - JOIN by someone already on a cancelled or past plan says the plan has ended, with no vote button.
   (`flows/user.ts`, `templates/copy.ts`, `clients/huddle.ts`, `apps/api/src/modules/whatsapp/adapters.ts`)

## JOIN after STOP (looked at, not changed)

- While stopped: JOIN gets no reply and joins nothing. Only START is answered.
- After START, then JOIN: the person joins as usual. In the one-to-one plan flow, someone who was
  already in that plan is shown the notice and asked to say yes again.

## Tests run

- `services/whatsapp`, all its tests (vitest): "Test Files  30 passed (30)", "Tests  891 passed (891)"
- API WhatsApp tests, local database: "Test Files  12 passed (12)", "Tests  116 passed (116)"
- API WhatsApp tests without a database: "Test Files  5 passed | 1 skipped (6)", "Tests  43 passed | 10 skipped (53)"
- Type checks: `services/whatsapp` and `apps/api` pass (after building the two shared packages).
- The full repository suite was not run. No GitHub Actions.

## Done when

- Small-letter code accepted, with a test: done.
- JOIN on a decided plan says where and when and offers no vote, with tests: done.
- JOIN after STOP noted, not changed: done.
- API WhatsApp tests, WhatsApp service tests and type checks: done.

## Known limits

- A decided plan is not found by its 6-letter code, only by the share link's code. The reply is
  "That plan code didn't work", as before; the app also looks up 6-letter codes only for open plans
  (and called-off group-loop plans).
- On a decided plan that is not a group-loop plan, a new person is still told "The plan has ended, so
  it can't take new votes". The wording is odd for a decided plan; it was left as it is.
- A letters-only small-letter word of 6 letters after JOIN that is not on the short common-word list
  is read as a code and answered "That plan code didn't work" (it uses one of the limited guesses).

## Left

Nothing for this task. Merging is for the orchestrator.

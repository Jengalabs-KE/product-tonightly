Status: finished
Model and effort I ran as: Sonnet family, medium
What I did: resolved the markers left on `oracle/pguest2` by reusing the fixm2 resolution, repaired one joined
comment line, checked the guest web page, and ran the listed tests on my own database (since dropped).
Files changed: apps/api/src/modules/guests/routes.ts, apps/api/test/guests/guest-rules.test.ts,
packages/contracts/src/guests.ts, .handover/pguest2-fixm3.md
Wiring files touched: apps/api/src/modules/guests/routes.ts, packages/contracts/src/guests.ts

Conflicts and how each was resolved:
- routes.ts, `asGuest` comment: pguest2's wording (a decided plan takes answer and name), plus a note on `takesIn`.
- routes.ts, `asGuest` checks: votes keep the happened / votes-closed order (rule b still comes first); the rest
  uses main's `what === "in" ? takesIn : takesAnswers`, refusing with `over()`.
- routes.ts, `joinGuestPlan`: main's `takesIn`, refusing with `over()`; main's approval comment.
- routes.ts, `answerGuestPlan`: main's "in" path and named-guest "out" refusal; pguest2's "also after the lock" comment.
- routes.ts, outside the markers: `claimGuestName` called `closed()`, which no longer exists; now `over()`.
  The `LATE_JOIN` comment was updated.
- guest-rules.test.ts (two blocks): pguest2's test title and comment.
- contracts/guests.ts: pguest2's out and decided-plan rules, main's name chip and organiser / link-reset rules.
  Main's "decided plan closes the name and refuses out" lines are dropped. The fixm2 copy had two comment lines
  joined into one; I split them again.

Test expectations changed: in guest-rules.test.ts, "a locked dinner plan ..." follows rule a (join, answer out and
name are taken), and the late join expects 201 (the route's declared status), not 200. Both as in fixm2.
No test was deleted or skipped.

Web check (paths under apps/web/app/(guest)/; no defect caused by the merge, nothing changed):
- Name chips: the web page does not show them and has no claim call. `isGuestCard` (_lib/guest/contract.ts:101-116)
  accepts a card with `chips` and `GuestApp.tsx` ignores it. There is no claim action in
  guest-api/[code]/[action]/route.ts:16-63. So a web guest cannot see or claim a name: not built yet.
- Named-guest "out" refusal: the web only makes light guests (join), so a web guest should not meet it. If the API
  did send that 409 `conflict`, the page keeps the API's message (_lib/guest/backend.ts:94-97, http.ts:9), shows it
  as an error (_components/guest/GuestApp.tsx:34-44, shown at 184 and 235) and leaves the card unchanged, so there
  is no false success. This was read in the code, not run in a browser.

Results for the merge seat:
| command | database | result | counts |
|---|---|---|---|
| vitest run test/guests test/guest-site-ip.test.ts test/contract/plans-guests.test.ts | pguest2_fixm3 | pass | 5 files, 52 tests |
| @tonightly/contracts vitest run | none | pass | 3 files, 23 tests |
| @tonightly/web vitest run "app/(guest)/_tests" | none | pass | 11 files, 126 tests |
| turbo run typecheck lint (api, contracts, web) | none | pass | 11 of 11 tasks |

Self-check against the brief:
- No conflict marker: the `git grep` printed nothing.
- Rules a to d: `test/guests` passes.
- Link reset, name claim, late "I'm in", named-guest "out" refusal: guest-rules.test.ts and plans-guests.test.ts pass.
- Guest site address rule: guest-site-ip.test.ts passes.
- Contracts and guest web unit tests: pass (table).
- Web page checked: see "Web check".
- Typecheck and lint: pass (table).
- Hand-over: this file, committed. Database pguest2_fixm3 dropped. Nothing pushed, nothing merged.

Known limits: no browser test, full suite or CI run.
What is left or risky:
- New work: name chips and claim on the guest web page. Until then, someone the organiser already added by name who
  joins from the web becomes a second, light guest, so they may be counted twice.
- `LATE_JOIN = false` no longer closes late joins by itself, because `takesAnswers` takes decided plans. If late
  joins become members only, `takesAnswers` must change too.
- packages/contracts/src/guests.ts (joining rule) still says no route lets the organiser approve a guest. Main's
  comment further down says the organiser approves, so the line looks out of date. Not part of a conflict; left.

## Founder said
nothing

# pwfix-needs, check: the sign-up limits and who can see them

Blockers: 0
Majors: 1
Minors: 4
Tests: pass

Verdict: walk major B is fixed. One privacy fault remains, so fix it before this lands.

Checked: `pwfix-needs-privacy-l41gq4` at `365f38d32`, merged locally with `origin/oracle/stack-1224d` at `7debf0ce3`. The merge had no conflict and was not pushed.
Reviewer: a session that did not write the fix. Report only, no code changed. Made-up people only.

## The questions

| Question | Answer |
|---|---|
| Are the limits saved, and can they be changed? | **Yes.** Saved to the account at Done, with or without the food yes. Seen, changed and taken back in Me, "Spending and travel". A failed save says so. They count in every plan and in Tilly's search. |
| Does anything of one person's choices reach another account on the same phone? | **Not fully closed.** See the major. The ordinary paths are clean: before sign-in, after sign-in, after sign-out, after a "not now", and in the new Settings page. |
| Are anybody's limits filled in without their yes? | **No.** A new person sees nothing picked, and Done then sends nothing. What is shown on a second visit is their own saved answer. Food needs are refused by the server without the yes. |
| Walk major A: does such a fault remain? | **Yes, one.** Whether it is the walk's own fault cannot be told, because its details were withheld. |

## Major

**1. A privacy fault remains in sign-up. Details held back.** Shown by local tests, not committed. It is unlikely in daily use, and the fix is small. The details can be given privately by the session that wrote this report.

## Minors

1. **An allergy can be lost when sign-up is opened again.** If the page could not read the account at first, and the person says yes to a food need again, the save replaces what the account held. An allergy saved earlier goes, with no word about it. In the same case, picking only an amount clears the saved areas. The page should not save over answers it could not read. The food part is older than this fix. Fix this one first. `FoodConsent.tsx:45`, `Needs.tsx:37-46`, `save.ts:91`.
2. **"Skip" on the food page clears limits already saved.** The page still shows them as picked. Done saves them again; leaving without Done loses them. It needs sign-up opened again after the limits were saved. `apps/api/src/modules/consents/clear.ts:39`.
3. **The hand-run consent clean-up now deletes good limits.** It counts every saved record of a person who said no to food needs as "allergies, diet or faith", and `--delete` removes it. Since this fix, such a record can hold only a spending limit and areas. `docs/ops/CONSENT-CLEANUP.md` says to repeat until every count is 0 and that repeating is safe. Until it is fixed, do not run it with `--delete` once this is live. `apps/api/src/modules/consents/cleanup.ts:53-54`.
4. **The web does not say that turning off health facts clears the limits too.** The phone now does. `apps/web/src/consumer/me/consentFlow.ts:34`, `apps/web/src/consumer/me/Privacy.tsx:20`.

Known from the fix's own hand-over and still open: the privacy notice needs a line for the two limits, and Nilay's choice whether turning health facts off should keep them. Also, `packages/analytics/README.md` and `docs/product/18-data-flywheel-and-warehouse.md` still list the allergy event, which the app no longer sends.

## Tests

On the local merge, with a local database:

- Phone, changed files and neighbours (onboarding, me, settings, plus, sessions, phone keys): `Test Files 20 passed (20)`, `Tests 402 passed (402)`
- Phone, app shell and place pages: `Test Files 31 passed (31)`, `Tests 382 passed (382)`
- Phone against the real server code: `Test Files 2 passed (2)`, `Tests 5 passed (5)`
- Server, consents, people, plan rules: `Test Files 10 passed (10)`, `Tests 149 passed (149)`
- Server, guests, privacy, limits, pitches, engine: `Test Files 16 passed (16)`, `Tests 196 passed (196)`
- Server, plans: `Test Files 12 passed (12)`, `Tests 205 passed (205)`
- Server, consent switch (the file the fix could not run; it has its own settings file): `Test Files 1 passed (1)`, `Tests 31 passed (31)`
- Contracts: `Test Files 27 passed (27)`, `Tests 362 passed (362)`
- Type checks of phone, server and contracts: clean. Lint of the changed files: clean.

My own extra checks, local only: 11 tests. 5 passed (new person, before sign-in, after sign-out, and Settings twice). 6 failed, and each is a finding above: major 1 (two), minor 1 (two), minor 2, minor 3. Minor 4 is from reading.

## Not checked

- No real phone and no browser walk. The page was driven in tests.
- The web app's own tests were not run: the fix does not change it.

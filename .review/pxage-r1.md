# Review pxage, round 1

Tests: pass
Round: 1
Findings: 5
Blockers: 0
Majors: 1
Minors: 4
Verdict: fix needed (one major)

Reviewed: `origin/claude/bar-lock-signup-perms-1vzhmc` at `75e2cb6d2`, merged locally with `origin/main` at `06399e11c`. The merge had no conflicts and was not pushed.
Reviewer: a fresh session that did not write this code. Report only; no code was changed.

## Findings

1. [major] `packages/huddle-engine/src/pitches.ts:107`. The private warning shown to the person who adds a place, on older plans, is not as general as it looks. When the age rule is the reason and it is about someone else, it now says "it doesn't fit everyone's needs". Every other personal reason in the same warning (budget, diet, allergy, "not tonight", area) still uses its own specific words, so this phrase only ever means the age rule. In a small plan that still gives away someone else's age answer. It is better than `main`, which said "18+ only", and plans made by today's New plan pages do not show this warning, so the reach is small. But the must is that nobody learns it. Checked by running each kind of limit through `addPitch` and comparing the words. Fix: use the same general phrase for every personal kind, as `flagsOf` in `apps/api/src/modules/plans/engine.ts` already does, and name the age answer only to the person it is about. That changes the rule "the pitcher's private warning keeps the detail" (comment on `flagsOf`) and the check at `apps/api/test/privacy/no-leak.test.ts:93`. Add a test that the age warning about someone else is word for word the same as the warning for another personal limit; the new API test only checks that the phrase is there.

2. [minor] `apps/web/src/consumer/session/AgeAsk.tsx:58`, `apps/mobile/src/features/plan/ui/AgeAsk.tsx:58`. The card says "You haven't told us yet" to anyone whose answer is off. That includes someone who turned the switch off on purpose, and someone under 18, who has no way to say so and is asked again each time the page or app is opened. Nothing wrong is saved. Fix: words that are true for both ("Your account doesn't say you're 18 or older"), and keep "Not now" on the device for longer.

3. [minor] `apps/api/src/modules/plans/loop.ts:570`. The message to the person whose own answer is missing says "Say so on the plan page or in Me". After "Not now" the card is gone from the plan page until it is opened again, and when the refusal comes while making a plan there is no plan page yet. Me always works. Fix: point to Me only, or show the card again after this refusal.

4. [minor] `apps/web`, the plan page. It measures 299.9 KB against a limit of 300.0 KB. It passes, but the next change to that page will fail the check. The builder says so too. Fix: move one more part of the page to load on demand, in a later task.

5. [minor] `apps/api/test/contract/plans-age-declared.test.ts`. The new "only you are told" message is used in three places: picking a place, changing the place after the lock, and making a plan with one fixed place. Only the first is tested. The other two read correctly. Fix: one test for each, for the person concerned and for someone else.

## The musts

- **Saved only for someone who ticked it, web**: met. `SignIn.tsx` sends the answer only when the box was ticked in this sign-up. Sign in shows no box and sends nothing. "Use another number" clears the tick. If the first save fails it is sent with the name. The link-page and party answers also need the person's own tap or tick.
- **Saved only for someone who ticked it, phone**: met. The code screen sends it only with a tick, and Sign in clears any earlier tick before the code is sent. The box now says "I am 18 or older". Old terms acceptances, which did not say it, do not count.
- **Two such people can lock a bar**: met. API test against a real database.
- **Someone who did not declare still blocks it**: met. Same test file; the place can be picked once they say so themselves.
- **Nobody learns another person's age answer**: not fully met, see finding 1. The rest holds: refusals say "doesn't fit everyone's needs" for every kind of limit, the flags the group sees are general, the list of who is missing stays on the server, and the database lets people read only their own row (staff support access is unchanged).
- **People who signed up earlier are asked, and nothing is set for them**: met. The card shows on Plans and the plan page (web), the plan page after joining from a link, and the plan page (phone). It saves only on "I'm 18 or older". There is no database change and no back-fill in the diff.

## Other checks

- The API's rule itself did not change: `filters.ts` still needs a yes from every member who is in.
- The hand-over lists older rules it did not change ("Existing rules, not changed"). They were there before this work, so they are not counted here. Nilay should decide whether they are meant to stay, because `docs/product/12` section 7 is stricter.
- No secrets, no personal data, no workflow changes, no vendor names in the diff or its commits. The changed fixtures and snapshots match the new box and switch.

## Tests

All run here on the local merge. Database tests ran on a throwaway local database built from the repository's migrations.

- huddle-engine, all: `Test Files  20 passed (20)`, `Tests  236 passed (236)`
- web, all: `Test Files  124 passed (124)`, `Tests  2059 passed (2059)`
- web, the two new age files: `Test Files  2 passed (2)`, `Tests  12 passed (12)`
- phone, onboarding, plan, settings and me: `Test Files  24 passed (24)`, `Tests  402 passed | 2 skipped (404)`
- API, age, plans, people, limits, pitches, votes (three groups): `Tests  63 passed (63)`, `Tests  102 passed (102)`, `Tests  121 passed (121)`
- API, privacy, scenarios, sign-in and more plan files (three groups): `Tests  43 passed (43)`, `Tests  83 passed | 10 expected fail (93)`, `Tests  105 passed (105)`
- Type check: api, web, mobile and huddle-engine, no errors. Lint on the changed files of all four: no errors.
- `First screens: 61 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.9 KB.`

Not run: the rest of the API suite, the rest of the phone suite, a real phone, and one single run through a real browser and API from sign-up to lock (the two halves are tested separately). The first try at the API tests failed because this session had not pointed them at its database; the counts above are from the corrected run.

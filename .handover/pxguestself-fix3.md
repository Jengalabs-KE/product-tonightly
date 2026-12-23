# PXGUESTSELF: third fix

Status: finished
Branch: the one this session was assigned (`pxguestself-fix3-8aa0ap`), from the second fix (`2c7511d39`) with `origin/main` at `b6934a8d4` merged in (clean). `main` had not moved when the work ended.
Model and effort: opus, medium effort as briefed. The session's set-up does not show the effort setting, so it is not confirmed.
Review answered: `.review/pxguestself-c3.md` (copied in). The blocker is fixed, and minors 2 and 3.

## What changed

- **Blocker (finding 1): the web app builds again.** Joining a plan sends this browser's id only when the browser can keep one. When it cannot, no id is sent and no stand-in, and the join still goes. File: `apps/web/src/consumer/plan/joinPlan.ts`.
- **Minor 2: a member waiting in line for a seat keeps their yes.** Moving a guest place that said "can't" no longer turns them into a no. They stay in line, and get the seat when the limit is lifted. File: `apps/api/src/modules/plans/routes.ts` (joinPlan).
- **Minor 3: Maybe or Pass from someone who says an added name is theirs is now saved.** They join as themself, as anyone new does, and the organiser is told as before. The name stays. Files: `asSelf.ts`, `AsSelf.tsx` in the web guest pages.

No migration. No contract change.

## Tests run

Made-up data. The database was the repo's local Postgres 17 set-up in Docker, built from all 139 migrations.

Failed first, with the new tests on the old code:
- Web: `Tests  5 failed | 42 passed (47)`. Two are the blocker, three are minor 3. The web type check failed on `joinPlan.ts` with the error the check named.
- API: `Tests  1 failed | 40 skipped (41)`. This is minor 2.

With the fix:
- Web, whole suite (the task names it): `Test Files  147 passed (147)`, `Tests  2279 passed (2279)`
- Web type check: clean. API type check: clean.
- Web production build (`pnpm build`): pass, `Compiled successfully`.
- First-screen check on its own fresh production build: pass. `First screens: 63 measured, 0 over 300.0 KB; biggest /me at 298.1 KB.`
- API, whole `test/guests` folder and `plans-seats-hidden-votes`, `plans-fork`, `plans-i-decide`, `plans-guests`: `Test Files  12 passed (12)`, `Tests  220 passed (220)`
- Lint of the changed API and web folders: clean.

Not run: the full API suite and the other packages' tests, a walk in a real browser, a real phone.

## Done when

- Started from the second fix, current `main` merged: yes.
- Round 3 check copied into the branch: yes.
- Blocker fixed, with a test that failed first: yes.
- Minors 2 and 3, only if small, with tests: yes, both, each with a test that failed first.
- Whole web suite, type check, production build and first-screen check: all pass.

## Known limits

- Where the organiser lets people in one by one, Maybe or Pass with an added name asks to join, and the vote is not saved. The page says so. This is how it works for anyone new.
- `/me` is 1.9 KB under the 300 KB first-screen limit. This fix did not cause that, but the next change to `/me` may pass it.
- An added name still counts twice when that person also joins from an account, until the organiser takes it off. Only the API can do that today; no screen does.

## For the landing

- API and web together.
- Line for `STATUS.md`: "pxguestself: third fix done. The web app builds on today's main; a waiting member keeps their yes; Maybe or Pass with an added name is saved."

## What is left

- A short check of this fix, then landing.
- Minors 4 to 9 of the round 3 check, unchanged.
- Nilay's yes to the phone step (round 1 major 2): someone who joins in the app after answering in a browser counts twice until they sign in there and tap "That's me".

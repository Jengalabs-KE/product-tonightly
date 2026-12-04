# plmn06-fix1 hand-over

Status: finished
Model: sonnet, effort: medium (attempt 1)

## What I did
Checked each finding against `main`. Fixed the ones still true and inside the file list.

| # | Result |
|---|---|
| 1 | Fixed. A closed plan keeps the guest's own answer ("You said you were coming" / "You told <organiser> you couldn't make it"). The "Message <organiser> if your plans change" line is gone, so a friend who never joined no longer reads it. The link card's "Say if you're in" is in `p/[code]/page.tsx`, off the list: not changed. |
| 2 | Not done. The finding text is cut off. As far as it reads (no name chips, no claim call), it is a new feature (the API has `chips` and a claim route, the page has neither). |
| 3 | Not true on main. The API now refuses a join on an `approval_needed` plan (409 `join_needs_approval`, "Ask the organiser to add you."), and every guest who joins is `join_approved = true` (`apps/api/src/modules/guests/routes.ts` join and claim handlers). The page shows the API's message. No waiting state is reachable. |
| 4 | Fixed. Each guest change bumps a counter. A poll that started before it is dropped. |
| 5 | Fixed. `pick_time` and `pick_both` show the "Are you coming?" panel (`asksComingOnly`). The API has `slots` now, but showing them is a feature. |
| 6 | Not done. The fix is a new setting (trust the forwarded address only when set). The current tests in `_tests/guest-backend.test.ts` expect today's behaviour and `_tests/` is off my list, so the change would break them. Needs the owner of those tests. |
| 7 | Mostly already true on main: a 409 `conflict` shows the API's own message. I added a README line saying the page is wired to `modules/guests` on main. |
| 8 | Partly stale. A happened plan already shows no buttons ("Answers are closed"). Left: the heading said "It's on." It now says "It happened." |
| 9 | Not true on main, same as 3. |
| 10 | Fixed. `normaliseCard` fills a field the API left out (null, 0 or false) before `isGuestCard`. A field of the wrong kind still fails. |

## Files changed
- `apps/web/app/(guest)/_components/guest/GuestApp.tsx`
- `apps/web/app/(guest)/_lib/guest/backend.ts`
- `apps/web/app/(guest)/_lib/guest/contract.ts`
- `apps/web/app/(guest)/_lib/guest/present.ts`
- `apps/web/app/(guest)/README.md`
- `tests/unit/guest-page-fix1.test.ts` (new)
- `.handover/plmn06-fix1.md`

## Tests run
- `tests`: `pnpm exec vitest run unit/guest-page-fix1.test.ts` → `Test Files 1 passed (1)`, `Tests 6 passed (6)`.
- `apps/web`: `pnpm exec vitest run "app/(guest)"` → `Test Files 3 failed | 11 passed (14)`, `Tests 133 passed (133)`. The 3 failed files could not load (`@tonightly/ui-web` / `@tonightly/fixtures` not built here): consent, party, party/pages. Not touched by this part.
- `apps/web`: `tsc --noEmit` shows many errors from the same unbuilt packages; none in the files I changed.
- Not run: Playwright e2e (no browser stack wired here). No e2e case added for 5 or 8: the mock plans (`_lib/guest/mock.ts`) are off my list and have no `pick_time` plan.

## Self-check
- No file outside the list changed. No migration, no workflow change, no new dependency.
- Tests for 1, 5, 8, 10 are unit tests in `tests/unit/`. I wrote them with the fixes, not before, so none was seen failing first. 4 (poll race) has no test: it is a React effect, no component test setup exists.

## Known limits / left
- 2, 6: not done (above). 3, 9: not true on main.
- Link card text "Say if you're in" (`p/[code]/page.tsx`) still shows on a decided plan.
- Existing tests in `_tests/` are untouched and still pass.

## Blocked on
Nothing.

## Founder said
(nothing typed during this session)

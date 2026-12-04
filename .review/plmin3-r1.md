Round: 1
Reviewed: `origin/oracle/plmin3` at af7adce6d339df8de993bf571f75224454bc51cb, forked from `main` at 801de84d (diff `origin/main...origin/oracle/plmin3`, 6 files)
Reviewer: Opus 5.5, effort high (a fresh session; did not write this code)
Findings: 5
Blockers: 0
Majors: 1

1. [major] .handover/plmin3-fix1.md:25 The round was not fully earned. The brief asks the builder to run typecheck and lint and paste the output. Lint was not run at all. Typecheck is reported as "FAIL, 4 errors" with "I did not check the cause or confirm it fails the same on the base", and the hand-over still says `Status: finished` while the build's Done-when line says "the commands pass". The code itself is fine: in this review, after building the web app's workspace packages (`pnpm --filter "@tonightly/web^..." run build`), `pnpm --filter @tonightly/web typecheck` and `pnpm --filter @tonightly/web lint` both exit 0, and `pnpm --filter @tonightly/tests typecheck` and `eslint unit/plmin3-fix1.test.ts` are clean. So the 4 errors were packages not built in that container. Suggested fix: the next part builds the packages first and pastes typecheck and lint output in its hand-over; no code change is needed for this finding.
2. [minor] apps/web/src/consumer/lib/windows.ts:183 The Now label now names the calendar day, but the Explore reply it must match still names the city day. `packages/ranking/src/explore.ts:520` labels Now with the city day, and its own test (`packages/ranking/test/explore.test.ts:243`) expects "Now, Sat 5 Dec, 01:00 to 03:00" at Sunday 01:00. The spec says the same: "The city day starts at 05:00 ... At 01:00 on Sunday, the app still says 'Saturday night'" (`docs/product/20-explore-and-things-to-do.md:143`). This file's header and its test "labels read as the reply's label does" say the web label reads as the reply does; after this change, at 02:00 on Sunday the web says "Sun 6 Dec" and the reply says "Sat 5 Dec". So the original finding 9 was not a defect by the spec, and the fix makes two sources of one label disagree. Only the fixture reads `windowLabel` today (`explore/fixture.ts:245`), so minor. Suggested fix: revert windows.ts:183 and the new test, and mark finding 9 "not a defect" (spec 20 line 143, ranking test line 243). If Nilay wants Now to name the calendar day, change `packages/ranking/src/explore.ts:520`, its test and spec 20 in one part, not the web alone.
3. [low] .handover/plmin3-fix1.md:15 Finding 8's line says a composed-path test "is not added ... I did not check whether it already has one". It does: `apps/web/src/consumer/test/tilly-shortcut.test.ts:72` to `:80` test an input, textarea, select and content-editable inside a shadow root through `composedPath`. Suggested fix: record finding 8 as "already fixed, with its test" so no later part redoes it.
4. [low] .handover/plmin3-fix1.md:19 Finding 11's line says OPEN-ITEMS.md "does not exist at the repo root". It exists at `docs/OPEN-ITEMS.md` and has no line yet for option (a) (overlapping events). It was off this part's file list either way, so "left" is right. Suggested fix: name `docs/OPEN-ITEMS.md` as the file for the next part, with the Saturday-market test case the builder already wrote.
5. [low] merge commit af7adce (subject) The merge commit's message names a branch that carries the AI vendor's name ("Merge claude/plmin3-fix1-a1-q3w27l into oracle/plmin3"). CLAUDE.md rule 8 and decision 146 keep that name out of commits and branch names. This comes from the merge step and the assigned branch names, not the builder. Suggested fix: for the orchestrator: word merge subjects by part ("Merge plmin3 fix1") and assign `cloud/` branch names as CLAUDE.md says.

## Was the round earned

- Build brief has "Done when": yes (four lines; "each code fix has a test that failed before it"). Met.
- Builder ran the touched tests and pasted count lines: yes (2 passed, 18 passed, 25 passed). Met.
- Builder ran typecheck and lint and pasted the output: typecheck reported failing and not looked into; lint not run. Not met (finding 1).
- Self-check and known limits: both present. Met.

## The build's "Done when", each judged

- Every numbered finding has one line in the hand-over: met. Lines 1 to 14 are there. Spot checks of the "left" reasons hold: removing `onPersonalisedChange` would break `explore/explore.test.tsx:465` (off list); `nav.test.ts:131` asserts `{ASK_TILLY.shortcut}` in Nav.tsx (off list) and nothing listens for `TILLY_OPEN_EVENT`; `Chip` in `plan/kit.tsx:137` has no `loading` (off list); `guest-wire.test.ts:155` tests the 404 link_gone path; the party card's failure title is in an off-list file and reads "Everyone's in." over "Party invite", which does not contradict. Two lines are imprecise (findings 3 and 4 above).
- Each code fix has a test that failed before it and passes now: met, checked in this review (the builder did not run them against the old code). With main's versions of `windows.ts`, `get-the-app/page.tsx` and `p/[code]/opengraph-image.tsx` put back in the working tree: `windows.test.ts` "Tests 1 failed | 17 passed (18)" (Expected "Now, Sun 6 Dec, 02:00 to 04:00", Received "Now, Sat 5 Dec, 02:00 to 04:00"); `plmin3-fix1.test.ts` "Tests 2 failed (2)". The branch's files were then restored. The finding 3 and 6 tests read source text, not a drawn card; named in the builder's known limits.
- No existing test weakened: met. `windows.test.ts` only gains one test; no expectation changed. `brand-assets.test.ts` untouched.
- Only listed files changed, the commands pass, `Status: finished` pushed: files met (the 5 listed plus the hand-over). Commands not shown passing by the builder (finding 1); they pass in this review.

## Goal check

- Does what the goal says and nothing extra: yes for findings 3 and 6 (plan card). Finding 9's fix is against the spec (finding 2).
- Get-the-app h1 now "Plansy for your phone"; no other "Tonightly" text left in that file.
- Plan invite card: on a failed read it draws "A plan on Plansy" with the pill, no site line; the footer "Everyone's in." still shows because the title differs from it. `og:title` for that case stays "Plansy" (page.tsx). Fine.
- Rules: no personal data, secrets or hard-coded paths; no workflow files; `main` untouched; commits by "Jenga Labs" with no AI credit line (merge subject: finding 5).

## Tests run in this review

Install: `pnpm install --frozen-lockfile --config.strict-dep-builds=false`, then `pnpm --filter "@tonightly/web^..." run build` (`pnpm turbo run build` could not start here: "Exec format error").
- `cd apps/web; timeout 900 npx vitest run src/consumer/test/windows.test.ts`: "Test Files 1 passed (1)", "Tests 18 passed (18)".
- `cd tests; timeout 900 npx vitest run unit/plmin3-fix1.test.ts`: "Test Files 1 passed (1)", "Tests 2 passed (2)".
- `pnpm --filter @tonightly/web typecheck`: exit 0, no errors.
- `pnpm --filter @tonightly/web lint`: exit 0, no output.
- `pnpm --filter @tonightly/tests typecheck`: 0 errors. `npx eslint unit/plmin3-fix1.test.ts` (in tests): exit 0.
- Not run: no database or browser tests apply to this diff.

Tests: pass
Verdict: fix needed

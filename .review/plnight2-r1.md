Round: 1
Findings: 9
Blockers: 0
Majors: 1

Review of `oracle/plnight2` at 9c88e3d0 against main (merge base 12413b1a). Reviewer: opus, high. A fresh session: I did not write this code.

Goal checked: the night page follow-ups. Web: the "We're here" and "I'm home safe" buttons send once on a double click. Phone: the Home safe screen says why when the server refuses. Chat: the first "I'm home safe" tap writes one chat line and tells the crew.

What the branch really changes. The three-dot diff shows 58 files because the branch copied the night feature in from `oracle/plnight`. Main's copies are the same as the branch's starting copies: `git diff 7c545af origin/main -- apps/mobile/src/features/night` and `git diff e48834a origin/main -- "apps/web/app/(consumer)/night"` both print nothing. The task's own change is about 900 lines in the night route, the notify catalogue and templates, the phone's home-safe data and screens, the web tap guard and links, and the web chat.

Was round 1 earned (decision 144 (6))? Yes. All four hand-overs (chat, web2, mobile2, fix1) give a definition of done with a named test for each line, paste the test, typecheck and lint results, and include a self-check. The gap is in finding 2: the database tests changed by fix1 have never been run.

## Findings

1. [major] `services/notify/src/templates.ts:166` On the phone, tapping the crew's "Home safe" notification goes nowhere. The template links to `tonightly://plan/<id>/night`, but `night` is not a plan section the phone accepts. `PLAN_SECTIONS` in `apps/mobile/src/shell/links.ts:11` lists vote, pitch, members, result, directions, booking, square-up, home-safe and take. The phone has no `app/plan/[planId]/night.tsx` route either: its night page is `/plan/<id>/directions` (see `apps/mobile/src/shell/analytics.ts:44` and the f07 Maestro flow). So `readTap` returns `path: null` and `RootLayout.tsx:104` pushes nothing. The app opens wherever it was, and the same link cannot be opened from the in-app inbox. Two tests pin the wrong link: `services/notify/test/templates.test.ts:113` and `services/notify/test/db/delivery.test.ts:66`. Suggested fix: link to `planUrl(c.plan, "/directions")`, the phone's night page, and update both tests. Then add a test that runs the template's URL through the phone's `pathFromLink` and gets a path back. Or add a `night` section and route on the phone, and do the same in both apps.

2. [minor] `services/notify/test/db/delivery.test.ts:50` Nobody has run the database tests that fix1 changed. That means the two new drain cases (`delivery.test.ts:50` and `:70`) and the new payload check at `apps/api/test/contract/night-homesafe.test.ts:66`. The chat part's 7/7 run came before fix1 added `firstName` to the payload. Fix1 said so and named them for the check. The first drain case also assumes class "tonight" at 00:40, which fix1 marked as untested. I read `policy.ts` `isDayOf`/`isTonight`: 4 h 40 after a 20:00 start is inside the 12-hour window, so the expectation looks right. It is still unproven. They could not run here either (see Tests). Also still unexplained: `apps/api/test/parties/privacy.test.ts` failed on the chat builder's stand-in database. Suggested fix: before merging, run `services/notify` `pnpm test:db` and, in `apps/api`, `test/contract/night-homesafe.test.ts`, `test/contract/wiring2.test.ts` and `test/parties/privacy.test.ts` against the Supabase container on jenga-cloud.

3. [minor] `apps/api/src/modules/night/routes.ts:73` "I'm home safe" now posts to the whole crew (a chat line plus a push that ignores quiet hours, because the class is "tonight"). But the route checks only that the caller is a member and that the plan is decided. A member who said "out" can still post "<name> is home safe." to everyone. So can any member before the night has started: `decidedPlan` works out `started` but `nightHomeSafe` never uses it. The apps show the button only after the night, so this takes a direct call or a stale screen. Suggested fix: in `nightHomeSafe`, call `tellCrewHomeSafe` only when the sender's `plan_members.state <> 'out'` and the plan has started. Still record the tap itself. Add a test for each case.

4. [minor] `services/notify/src/catalogue.ts:101` `night_home_safe` is marked `whatsapp: "day_of"`, but the WhatsApp worker refuses every type except `plan_locked` and `plan_reminder` (`apps/api/src/modules/whatsapp/jobs.ts:77`). Take a crew member with WhatsApp linked and no phone that takes push. `policy.ts:182` picks WhatsApp, and the row ends as failed ("no WhatsApp template for night_home_safe"). The same happens when push finds no device and the row falls back to WhatsApp. The README says "push only for now", but the catalogue says otherwise. Suggested fix: set `whatsapp: "never"` until an approved template exists, so the row is cleanly suppressed as `no_channel`. Or add the template (this needs Nilay's Meta account).

5. [minor] (merge) The branch does not merge cleanly into main. `git merge-tree --write-tree origin/main 9c88e3d0` shows conflicts in 7 files: `apps/mobile/src/features/night/__tests__/screens.test.tsx`, `data/homeSafeTell.ts`, `screens/HomeSafe.tsx` and `screens/Night.tsx`, plus web `_night/NightPage.tsx`, `_night/links.ts` and `_tests/night.test.tsx`. The cause is that the night feature was copied in, not merged. Main's copies equal the branch's starting copies, so the branch's side is right in all 7. Suggested fix: when merging, take the branch's side for these 7 files. Then check that the night folders match the branch tip and rerun the phone and web night tests.

6. [minor] `apps/web/vitest.config.ts:5` The web night tests (`app/(consumer)/night/_tests/*`, 72 tests including the new double-click and ride-link tests) are still outside the web app's `include` list. So `pnpm test` and the lean `turbo --filter='...[origin/main]'` check never run them. They run only with `-c "app/(consumer)/night/vitest.config.ts"`. This was inherited from `plnight` and is still open. Suggested fix: add `"app/[(]consumer[)]/night/_tests/**/*.test.{ts,tsx}"` to the include list (with JSX set to automatic), or call the night config from the `test` script.

7. [minor] `apps/mobile/src/features/night/README.md:66` The phone README is out of date. It says any failed call is kept and retried, and names only "Try again now". The code now handles a refusal differently. A 409 shows "This plan isn't on right now." A 403 or 404 shows "You're no longer on this plan." Neither retries, and the button reads "Check again", one route call per tap. The night card says "Your crew wasn't told." The README also doesn't say that the first tap now posts a chat line and notifies the crew. Fix1's hand-over names the same gap. Suggested fix: update the Home safe (E5) bullet to match.

8. [low] Commit `76d6fcb` and commit `9c88e3d` have merge subjects that name the AI vendor's branch prefix ("Merge claude/plnight2-…"). `.handover/plnight2-mobile2.md:2-3` and `.handover/plnight2-web2.md:27` name it too. Rule 8 and decision 146 forbid this. Suggested fix: when merging into main, write the merge messages with part names only, and drop or reword the `.handover/` files, as `plnight` did.

9. [low] `apps/web/app/(consumer)/night/_night/links.ts:41` The new `rideLinks(v, { home: true })` option is never used. The web page shows only the links for getting to the venue, and the hand-over says the same. Suggested fix: show the going-home links next to "I'm home safe" on the web page, or remove the option until it is used.

Checked and fine:
- First-tap-only logic (`routes.ts:76-82`). The row is inserted, and `update … where home_safe_at is null returning` takes the row lock. So a second tap, or a simultaneous one, finds no row and tells nobody. This holds when the row already exists from a "We're here" tap.
- Who gets the push: `join_approved and state <> 'out' and user_id <> sender`. The name is cleaned and capped at 60 characters. The template runs it through `clean()`, which cuts links and phone numbers (tested).
- Web chat: a line is "mine" only for `authorKind === "user"` (`chatMine.ts`). The system line is labelled "Tonightly". That label is older than this branch.
- Phone: `outcomeOfError` sends 409 to `not-on` and 403 or 404 to `left`. Everything else retries. Refused plans are skipped by the background retry. "Check again" is one route call. Everything is cleared at sign-out.
- Web tap guard: one send per button. The button is freed on success, failure or an exception. The two buttons don't block each other.
- No location or contact data is stored or sent. Test names are made up, and the phone numbers in tests are dummy `000` numbers. No workflow files were changed.

## Tests (run here, at 9c88e3d0 plus the hand-over commit)

Setup: `pnpm install --frozen-lockfile --config.strict-dep-builds=false` (exit 0). Packages built with `pnpm --filter "@tonightly/notify^..." --filter "@tonightly/api^..." --filter "@tonightly/web^..." --filter "@tonightly/mobile^..." run build` (exit 0).

- Phone night tests (`data`, `homesafe-errors`, `logic`, `noPayments`, `ride-links`, `screens`, `wired`): "Test Files 7 passed (7) / Tests 123 passed (123)". `fakeNightApi.ts` is a helper those tests import, not a test file.
- Web night tests, `vitest run -c "app/(consumer)/night/vitest.config.ts"` (`night.test.tsx`, `squareup.test.tsx`): "Test Files 2 passed (2) / Tests 72 passed (72)".
- Web chat, `src/consumer/test/chatMine.test.ts`: "Test Files 1 passed (1) / Tests 6 passed (6)".
- Notify, `test/config-catalogue.test.ts` and `test/templates.test.ts`: "Test Files 2 passed (2) / Tests 32 passed (32)".
- Typecheck, `pnpm --filter @tonightly/mobile --filter @tonightly/web --filter @tonightly/api --filter @tonightly/notify typecheck`: all four "Done" (exit 0).
- Not run: `apps/api/test/contract/night-homesafe.test.ts` and `services/notify/test/db/delivery.test.ts`. They need a database, and this session has only the Postgres 16 binaries, without PostGIS or pgvector, which the migrations need. I installed nothing and started no container. They are not counted as passed (see finding 2).
- No CI or GitHub workflow was run.

Tests: pass
Verdict: fix needed

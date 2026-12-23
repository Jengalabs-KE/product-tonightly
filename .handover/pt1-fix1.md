# PT1, first fix: old sign-ins are ended, not only refused

Status: finished
Ran as: opus, effort medium
Branch: `claude/product-tonightly-pt1-fix1-61vxgn`, from `claude/auth-guards-live-code-gnmi9a`, with main merged in. Review fixed: `.review/pt1-r1.md` (copied here). Nothing was deployed and no staging setting was changed.

## What changed

**Finding 1 (the major): fixed, all three parts.**

- **Old sign-ins no longer come back.** When the API starts with `TESTER_CODES=on`, it ends every sign-in that no invite code opened, before it answers its first call. Turning the switch off later does not bring them back. A tester's own sign-in is kept.
- **Older phones get no more notifications.** The same step removes the push rows of those accounts, and of anyone not signed in by a live code.
- **Cancelling always stops push.** The cancel now counts only sign-ins from a live code.
- The hourly clean-up repeats the step, so nothing that slipped in during a restart stays. With the switch off, the step does nothing.
- If the step fails (database down), the API does not start. This is on purpose: the page says people are signed out, so it must be true.

**Minors**

- 2 (merge): done. Main is merged in. `SessionProvider.tsx` keeps main's `refresh` and the branch's `api` wrapper. `limits.ts` keeps the tester limits; its `check` function was dropped because main removed it and nothing uses it.
- 6 (push after a code's last day): fixed by the same step, within about an hour, while the switch is on.
- 4 (number already has an account) and 5 (WhatsApp guest accounts): now said on the page. No code change.
- 3 (lock wait), 7 (number screen wording) and 8 (`make` with no keyboard): not done. They are in other lines, and 7 needs Nilay's words.

**Page:** `docs/ops/TESTER-CODES.md` now says what really happens at the switch, on cancel, on the last day and on going back.

No new migration, no contract change, no screen change.

## Tests run

The new tests ran first against the old behaviour: `Tests  8 failed | 31 passed (39)`. The 8 are the new tests, each for the expected reason. After the fix:

- API sign-in folder (`test/auth`), real local database: `Test Files  5 passed (5)`, `Tests  121 passed (121)`
- API staff tester codes, worker, route table: `Test Files  5 passed (5)`, `Tests  42 passed (42)`
- Web session, invite and view-as (for the merge): `Test Files  6 passed (6)`, `Tests  103 passed (103)`
- `infra/staging/test-staging.sh`: 148 ok, 0 FAIL
- Type checks of API and web: no errors. Lint of the changed API folders and the web session folder: clean.
- The built server by hand: it ended the old sign-ins, then listened. With the database down it stopped with exit 1.

Not run: the full suite (as briefed), phone, console and contracts tests (not touched), web page sizes.

## Done when

- Start from the pt1 branch and merge main: met.
- Review read and copied in: met.
- Every major fixed, each with a test that failed first: met (one major, three parts, plus the API start and the hourly clean-up).
- Minors only where small and in the same lines: met (2, 6; 4 and 5 on the page).
- The page says what really happens: met.
- No steps to abuse anything: met.

## Known limits

- A push row does not say which sign-in it came from. A tester who was already signed in at the switch can lose notifications until they open a plan in the app again.
- Restoring a database backup from before the switch, with the switch off, brings the old sign-ins back. The page says so.
- Web page sizes were not measured again. The reviewer measured the plan page at 299.9 KB with the same merge.
- In this container `scripts/db-start.sh` failed on its network check and `services/whatsapp` did not build cleanly (`people-run.ts` is outside its `rootDir`). Neither was changed.

## What is left

1. A short check of this fix, then land it.
2. Nilay: one line of copy for the number screen for testers (finding 7).
3. Then the switch-over in `docs/ops/TESTER-CODES.md`, after Nilay's go-ahead.

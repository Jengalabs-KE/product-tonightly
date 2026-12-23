# pwfix-consolefacts

Status: finished

Model: the one set in the brief (not named here, per the repository rule). Effort: medium.
Branch: `claude/pwfix-consolefacts-9ltfgz`, from `origin/main` at `43482c62a`.

## What changed

- **M3, takedown clock.** The app sends no takedown alert and records none. "founder alerted" is now "tell the founder" (from 20 hours), and "alert" is now "act now". The Takedowns page says the app sends no alert.
- **M3, Cost page.** It no longer says the founder and ops are alerted at 70%. It says the service is marked on the page and no message is sent.
- **M5, Cost page.** The 14-day total now comes from the daily budget (`budget_days`), so WhatsApp and other services without a run log are in it. It counts today and the 13 days before. It says it leaves out bills the app does not record, such as hosting and sign-in text messages. The table under it now says it lists agent and finder runs only.
- The browser test that expected "founder alerted" now expects "tell the founder".
- One entry in `STATUS.md`.
- No database step, no SQL change, no data query change.

## Tests

New file: `apps/admin/test/unit/console-facts.test.tsx`.

Before the fix (all four failed):

```
 Test Files  1 failed (1)
      Tests  4 failed (4)
```

After the fix, the admin package's unit tests (`vitest run --project unit`):

```
 Test Files  19 passed (19)
      Tests  201 passed (201)
```

`pnpm run typecheck` and `pnpm run lint` in `apps/admin`: both clean.

Not run:
- Database tests: Docker is not running in this session, so the local database could not start. Nothing under `supabase/` or in the console's data queries changed.
- Browser tests (`e2e`), including the one line edited: they need the same local database.

## Done when

- M3, "founder alerted" only when an alert really went out: done. No alert can go out today, so the words never show.
- M5, the total holds all spend or says what it leaves out: done. It holds all spend in the daily budget and names what is outside it.
- A test that failed first for each: done.
- Tests of changed files and neighbours: done.
- Database tests of changed packages: **not run** (see above).
- Type checks: done.
- Database step numbering: not needed.

## Known limits

- Nobody is alerted about a takedown or a budget. Someone has to look at the console. `infra/monitoring/healthcheck.sh` can warn when switched on; it was not changed.
- The Takedowns page still lists the rule's first and founder hours; the middle mark (12) is no longer named.

## What is left

- Run the database and browser tests where Docker is.
- If Nilay wants real alerts: a separate task to send them and record each one, then show "founder alerted" from that record.

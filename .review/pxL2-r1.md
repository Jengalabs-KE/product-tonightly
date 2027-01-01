# pxL2: approvals of a deleted account lose the name and the notes, check round 1 of 4

Reviewed commit: `5f386aea9`, against `origin/main` (`16cf127c3`, looked up again at the end). It joins with that `main` without a clash.
Blockers: 0
Majors: 3 (all three are on `main` too; none is made or made worse by this work)
Minors: 1
Tests: pass
Verdict: may it land: **no**, not before finding 1 is settled. It is about the same promise as this work.

The checker did not write the code. Made-up data only, on local throw-away databases. They are removed.

What this work sets out to do, it does: a deleted person's **own** approvals lose the name and the notes at the right moment, never earlier. `main` keeps strictly more than this. If the owner accepts finding 1 as a row of its own, nothing in the step itself stands in the way.

## Findings

This repository is public. The three majors are open privacy faults, so only page and severity are here. The owner has the place in the code, the trigger and the fix.

1. [major, main too] `/delete-account` and `/privacy`: what we say about the name and the notes after an account is deleted. Reproduced through the API, on `main` and on this commit. A fix was tried in a copy and closed it; it needs a choice by the owner, because one new test expects today's result.
2. [major, main too] `/delete-account`, the line on booking records. Reproduced through the API, on `main` and on this commit. A fix was tried in a copy and closed the case tried.
3. [major, main too] `/delete-account`, the promise that the account goes in time. This is the row this work added to `docs/OPEN-ITEMS.md`. Reproduced on `main` and on this commit. A fix was tried in a copy and closed it.
4. [minor, new] The sentence says a record keeps "only that you approved it, for what and when". It also keeps the account's random ID. `/delete-account` and row 37 of `docs/legal/19` say so beside it. These do not: `apps/web/app/(consumer)/privacy/page.tsx:24`, `apps/site/src/pages/privacy/app.astro:253` and `:304`, `docs/legal/01-privacy-notice.md:149` and `:168`, `docs/legal/08-record-of-processing.md:26`.
   Trigger: read one of those pages alone. Smallest fix: add "with your account's random ID" there, as on `/delete-account`. Not tried. Main too: no, the word "only" is new.

## 1. Accounts in every order

426 made-up accounts with 1,278 approvals. Each approval was used, ran out, was revoked or stayed open, before or after the deletion, in six rounds with two nightly runs each. A backup was taken after round 2 and restored after round 4 with the repository's own scripts, so the accounts deleted since then were deleted again from the deletion list. Then two more rounds.

| Looked at | Result |
| --- | --- |
| After every nightly run: words that should be gone | 0 |
| After every nightly run: words gone too early | 0 |
| Rows lost, other columns changed, code of the details not matching | 0 |
| Accounts that stay (never deleted) | whole, also when used or run out |
| At the end: name or note of a deleted account in any table, history or log | 0, in the first and in the restored database |
| What staff can read of deleted accounts (762 approvals) | 0 with a name or a note |
| One more nightly run | clears 0 |

These accounts each had their own booking and no plan. Findings 1 to 3 come from cases beyond that.

- The restore script stopped at its comparison of default rights, because the database image here is not the one on the server. That stop was taken out in a scratch copy; every other step ran as it is.
- 100,000 approvals to clear in one night took 27 seconds; the next run took under 2.

## 2. The step itself

- Run twice on an empty database: the second run changes nothing, and the result is the same as a fresh build.
- Run twice on a full database with 50 approvals waiting to be cleared: no row changed. The next night cleared 50, the one after 0.
- Rights and owners of every function and table are as before. The only new one is the helper, for the owner alone. The service key, a signed-in person and a visitor cannot change an approval, also not with the clean-up's setting on.

## 3. The sentences

- "once the approval is used or has run out", "nightly", "7 years", "as we showed it to you" in the copy of a person's data: so, tried.
- "keeps only ...": see finding 4. The number of people stays too; read here as part of "for what".
- The name and the notes, for everybody: see finding 1. Booking records without name or notes: see finding 2.
- The advocate's question on the 7 years is still there, in both places.

## 4. Tests

Tests: pass

| What | With the change | Without it |
| --- | --- | --- |
| new SQL test | `1..50`, 50 ok | does not run: the helper is missing |
| `012_deletion_test.sql` | `1..52`, 52 ok | 51 ok, 1 not ok (the new check) |
| all SQL tests | `Files=83 ok=6143 not_ok=0` | not run |
| API, `privacy.test.ts` | `Tests 14 passed (14)` | `Tests 1 failed / 13 passed (14)` (the new one) |
| web, the two page tests | `Tests 24 passed (24)` | `10 failed` with the old pages |
| website, `app-privacy.test.ts` | `tests 30, pass 30, fail 0` | `pass 29, fail 1` with the old pages |
| API, WhatsApp, two files with approvals | `Tests 20 passed (20)` | not run |
| `role-rights.test.mjs` | `tests 4, pass 4, fail 0` | not run |
| `concurrency-check.sh` | `All concurrency checks passed.` | not run |

- The new SQL test with one rule broken at a time: 11 of 11 turned it red.
- Older tests: none weaker. One label in 012 and two page checks changed, because the old words are no longer true; each got a stricter check beside it.
- A first run of `privacy.test.ts`, at the same moment as two other API runs, had 2 failures from the limit on tries: the runs share one counter of made-up phone numbers. Alone, on a fresh database, it is green.

Not checked:
- The server's own database and backups. The rights comparison of the restore script on the server's image.
- A payment approval through the real payment path; only made-up rows with its action.
- The rest of the web, website, phone and console tests. Types and lint.
- Whether the law allows 7 years: that is the advocate's question.

## Ready rows

| Where | What | When |
| --- | --- | --- |
| `/delete-account`, `/privacy` | pxL2 check r1, finding 1 (main too). The owner has the detail. | major, before real people use it |
| `/delete-account`, booking records | pxL2 check r1, finding 2 (main too). The owner has the detail. | major, before real people use it |
| account deletion, booking records | pxL2 check r1, finding 3 (main too): the pxL2 row already in the list, now reproduced. The owner has the detail. | major, before real people use the desk |
| `/privacy` (web), `/privacy/app` (website), docs/legal 01 and 08 | pxL2 check r1, finding 4: say that the random ID stays too. | minor |

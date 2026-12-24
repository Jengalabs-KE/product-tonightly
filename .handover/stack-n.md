# stack-n: two checked pieces put together

Base: `origin/main`, first at `f2e09489a`, then at `8883cdf42`. One squashed commit for each piece, one merge of main, then one for these notes and the status. Main is an ancestor of this branch, so it can be moved forward to it.

**`stack-m` (saved food needs are kept) is in.** It was only started when this work began. It landed on main while the tests ran, so main was merged in (`8ae09a601`) and everything under Counts was run again on the result, except the two lines marked "before main came in", which nothing in `stack-m` touches. A merge and not a replay, because the two piece commits were already pushed.

## What is in

| # | Commit | Piece |
| --- | --- | --- |
| 1 | `1c0418a9e` | pxagreed, fix 1: the server keeps who agreed to which terms; web and phone send the tick. With the report of its check |
| 2 | `271bca42f` | pfgapm: vote totals on a plan that ended with no decision, loading totals on the phone, old vote-rule words. With the report of its check |

Nothing was left out. Before main came in, no line of app, API or package code differed from the pieces' own branches.

## Clashes, and what was kept

| Where | Clash | Kept |
| --- | --- | --- |
| Database step number | Both pieces used `20261224090000` | Piece 1 keeps it. Piece 2's is now `20261224090100_pfgapm_01_totals_ended_without_decision.sql`. Its one mention (`.handover/pfgapm.md`) is changed |
| `apps/web/src/consumer/session/SignIn.tsx` (piece 1 and `stack-m`) | Each added its own function at the same place: `saveTerms` and `loadFood` | Both, unchanged |
| `STATUS.md` (piece 1 and `stack-m`) | Both added entries at the top | All |
| `docs/OPEN-ITEMS.md` (both pieces and `stack-m`) | Both added rows at the end | All: `stack-m`'s ten, then piece 1's five and piece 2's one |

No file is in both pieces. No entry or row was lost, compared with main and with this branch before the merge.

Where piece 1 meets `stack-m`, read and tested:

| Where they meet | Both sides' behaviour |
| --- | --- |
| Web sign-in | The terms question comes right after the code, for an account that has its name. The food step comes only in a new account's sign-up. Nobody sees both in one sign-in |
| Phone sign-up (`Onboarding.tsx`, `fakeApi.ts`, `screens.test.tsx`) | `stack-m` keeps one current copy of the answers. Piece 1 sends the tick and has the "Use another number" step. Git joined them; the tests of both pass together |
| `accountClient` on the phone | `stack-m` moved its check into a shared function. The terms send uses it as before |

Small changes to notes, not to code:
- `docs/OPEN-ITEMS.md`: the first pfgapm minor is added. Three of piece 1's five rows (2, 3 and 5) named a wrong file path; corrected.
- `.handover/pxterms.md` is as on main. Vendor and model names were taken out of the notes the pieces brought.

## Second read of piece 1's fix commits

Read: the merge of main (`016aad766`), the fix (`7116a2571`) and its notes (`ba46f1770`). **No blocker, no major.**

- The merge changed no code of the piece.
- The major is closed. The list of terms sends under way is emptied when the person leaves, in the way the app's other stores are. It is listed as "goes", and the tests fail without the fix (tried: 2 failed, 14 passed; with it, 16 passed).
- The `/agree` step now has a feedback screen name ("Sign in"). Right.
- Looked for harm from emptying the list during a send: if the same person signs in again at once, the answer can go twice. The API keeps one row and the first time, so nothing is lost or doubled. An answer that comes back after someone else signed in is dropped.
- The one fault found was in the open-items rows (paths, above).

## Database steps, in order

1. `20261224090000_pxterms_01_terms_records.sql`
2. `20261224090100_pfgapm_01_totals_ended_without_decision.sql`

Both sort after main's last (`20261224080000`). Each was run a second time on the full database, in order: no error, and the table, view, functions, rights, rules and triggers were the same after.

## Release order

1. **Database**, both steps. Step 1 must be there before the API: the API reads the new table at every sign-in, so without it nobody can sign in.
2. API. It must also go before web and phone for the saved food needs: an older API refuses their new field.
3. Web.
4. Phone builds, any time after. Old builds keep working.

## Counts

| What | Result |
| --- | --- |
| Phone, whole unit suite | 2622 passed, 2 skipped, 0 failed (172 files). The two skipped only draw pictures when asked to |
| Web, whole unit suite | 2954 passed (227 files) |
| Web first-screen check, with a production build | 67 pages measured, 0 over 300.0 KB. The plan page is the biggest: **299.3 KB** (main at `f2e09489a`: 298.9) |
| Database rules (pgTAP), all 77 files | 5904 ok, 0 not ok (main, same set-up: 76 files, 5873 ok) |
| Ranking and notices database tests | 326 ok, 0 not ok (13 files), before main came in |
| API: the files that touch terms, sign-in, totals, plans rules, privacy, consents, food needs (`people`), guests, worker, routes (not the WhatsApp module's own tests) | 585 passed (39 files) |
| Contracts, whole suite | 378 passed (30 files) |
| Brand check (`brand/social/check.py`) | All checks passed, before main came in |
| Type checks | contracts, API, web, phone: no errors |
| Lint of all 47 changed code files | no errors |

## Failures, and whether main has them

**On the final result no test fails.** What was seen on the way:

- Phone, whole suite, **before** main was merged in, beside the web suite: 2 failed, 2589 passed. They were "action tiles, with no haptic…" (`night/__tests__/screens.test.tsx`) and "after a save there is nothing to ask about" (`settings/__tests__/phoneData.test.tsx`). No piece changes either folder. The two files then passed 3 runs of 3 here, and both passed in the final whole run. On main the same two files, 3 runs: one failure, in another touch test of the same group ("a Square up row highlights and keeps its size"). So main has unsteady tests in that group too, but these exact two were not seen failing there. A busy machine is the likely cause; not proved, not changed.
- One phone run was thrown away: main was merged in while it was still going, so it read files from both. Its 3 failures were in `twoPeople.test.tsx`, which passes in the final whole run and 3 more times alone.

- **Main has this too:** `services/whatsapp` does not build (`rootDir` error in `evals/people-run.ts`). Seen on main itself. Its files are not changed here. Not needed by the web, phone or API tests.

## Not run

- The rest of the API, agents, console, WhatsApp, payments and importers: no piece changes them.
- Docker image builds, browser journeys, a real phone, an old phone build, the full CI run.
- There is no Docker here, so the database was a local throw-away PostgreSQL 16 with small stand-ins for the hosted parts (sign-in, storage, live messages, vault). Nothing was loaded anywhere.

## To know at landing

- The plan page has **0.7 KB** left under the first-screen limit. Measure again if anything else for the web lands beside this. The next piece that adds to that page may pass it.
- Open minors of piece 1 are in `docs/OPEN-ITEMS.md`. Of piece 2, only the first is, as the brief asked; the other four are in `.review/pfgapm-chk.md`.
- For Nilay: the four questions in `.handover/pxagreed.md`, and open voting.
- No switch changed.

## Verdict

**Ready for the merge session.** Both pieces are in, `stack-m` is in, every clash is settled with both sides kept, the second read found no blocker or major, and no test fails on the final result. The database steps must go out before the API.

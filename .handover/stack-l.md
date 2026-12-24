# stack-l: three checked pieces put together

Base: `origin/main` at `845407c87`. One squashed commit for each piece, then one for these notes and the status.

## What is in

| # | Commit | Piece |
| --- | --- | --- |
| 1 | `553eebed3` | A phone's pages belong to the person signed in (phone only) |
| 2 | `925fffcd4` | pftakem, fix 1: the Takes feed on phone and web, with the report of its check |
| 3 | `d6cfd0ac1` | pxwebaddr, fix 1: the web app works from whatever address opens it, with the report of its check |

Nothing was left out.

- Piece 1 is the commit named in the brief and no later one. Its two first commits (Takes lists belong to one account) are on main already, word for word the same, so they were not taken again. Its own notes file was left out, as asked.
- Compared line by line: each piece changes the same lines of code here as on its own branch.

## Clashes, and what was kept

| Where | Clash | Kept |
| --- | --- | --- |
| `STATUS.md` (piece 1 and main) | Both added an entry at the top | Both. Piece 1's entry is reworded: it now says checked, and no longer names its branch or its notes file |
| `STATUS.md` (piece 3 and the two entries above) | The same | All. Piece 3's entry now also says "fix 1", "checked", and what to settle before production |

**Pieces 1 and 2 both change phone screens, but no file is in both.** Git had nothing to settle in the code. Where they meet:

| Where they meet | Both sides' behaviour |
| --- | --- |
| Someone else signs in with the Takes feed open | Piece 1 starts every page afresh when a person leaves. Piece 2 also makes the feed one per account. Both stay; the second does no harm |
| `useLoad` (piece 1) under `takes/Feed.tsx` (piece 2) | Piece 1 lets a change to loaded data count only for the account and list it was made for. Piece 2 adds older pages and late reactions through it. Both hold: the tests of both pieces pass together |
| The list of what is kept in memory (piece 1's test) | Piece 2 keeps nothing outside its page, so the list needs no new line. The test passes |

`docs/OPEN-ITEMS.md` was not changed. In `STATUS.md` no entry was removed. In the notes the pieces brought, the vendor part of branch names was taken out.

## Database steps

None. **Order of release:** any. Web needs a new release, the phone app a new build. On staging, piece 3 starts to count with the next web rebuild.

## Counts

| What | Result |
| --- | --- |
| Phone, whole unit suite | 2578 passed, 2 skipped (169 files). The two skipped only draw pictures when asked to |
| Web, whole unit suite | 2937 passed (225 files) |
| Web first-screen check, with a production build | 67 pages measured, 0 over 300.0 KB. The plan page is the biggest: 298.9 KB (298.8 before) |
| Database rules (pgTAP), all 76 files | 5873 ok, 0 not ok (the same as main's last count) |
| Staging set-up, `test-staging.sh` | exit 0, 223 ok, 0 FAIL |
| API and agents: the two tests that read the staging files | 14 passed (1 file), 31 passed (1 file) |
| Backup and restore test (reads the staging guide) | 100 passed, 0 failed |
| Type checks | web, phone (both settings files): no errors |
| Lint of every changed code file | no errors |

## Failures

**None, so there was nothing to compare with main.** The three phone tests known to fail on a busy machine passed. The phone and web suites ran side by side with two workers each.

## Not run

- The rest of the API, notices, console, WhatsApp, payments, ranking and importers. No piece changes them.
- `test-front-door.sh`: it needs Caddy, which is not on this machine. `Caddyfile` is unchanged, and the check of piece 3 ran it.
- Docker image builds, browser journeys, a real phone and the full CI run.
- Nothing was loaded anywhere. The database was a local throw-away one.

## To know at landing

- **Walk the phone build once:** sign out and in as someone else with Plans, a plan and Ask open. The tests stand in for the navigators, so piece 1 has not been seen working in the app.
- **Before production:** set `NEXT_PUBLIC_SITE_URL` in the web build. Nothing makes a build do so, and without it link cards use the host name of the request.
- **Takes feed, still open** (`.review/pftakem-chk2.md`): n1 first (phone: a page can be missing from the middle of the feed after a late answer), then n2, n3, m3 and the second half of m10. They were not added to `docs/OPEN-ITEMS.md`, as the brief did not ask for it; `STATUS.md` names them.
- The plan page has 1.1 KB left under the first-screen limit.
- The phone app's own address is still fixed when it is built.
- No switch changed. Parties stay off.

## Verdict

**Ready for the merge session.** All three pieces are in, the one clash is settled with every entry kept, and no test fails.

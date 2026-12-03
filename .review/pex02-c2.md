# pex02, check c2 (of fix2)

Check: 2
Fixed: 1
Still open: 0
Tests: pass

Checked: branch `oracle/pex02` at merge `6621173d` (main at task start `be34fb64`). Fix2 diff `681e28c2..6621173d`
(commits `45bc920f`, `429d56e4`). Earlier finding read from `6a15ea09:.review/pex02-c1.md`. No code tests apply:
this is a docs-only change; the test is the diff and grep checks below, and they came out as expected.

## Verdict

- **N1 (major): fixed.** The routes table now gives `GET /explore` to `pex35` (line 608) and `GET /feeds/:feed` to
  `pex30` (line 620). `POST /ask` (622) and `POST /plans/:planId/tilly-picks` (623) stay on `pex44`. Line 215 now says
  `GET /explore` too (changed on the founder's word, 3 Dec 17:32 EAT; wanted, not scope creep). No `POST /explore`
  is left. Part 7's functions table (576-579) and the open point at 774 already put `ranking.window()`,
  `ranking.explore()` and the `ranking.feed()` change in `pex30`, and `pex44` is only `find_things` (411). They agree
  with the plan of record (lines 415, 420, 434).
- **Nothing else changed:** exactly 3 lines differ from `6a15ea09` under `docs/`.
- **New blockers or majors from the fix: none.**
- **New minor (from the method change):** see finding 1. It goes to open items.
- Rules: fix2 touched only `.handover/pex02-fix2.md` and the spec; `6621173d` is not on `main`; no secrets or client
  data; no AI mention in the fix2 commits.
- c1's minors N2 to N7 are still open, as the fix2 hand-over says. Fix2 did not make any of them worse. Not counted.

## Findings

1. [minor] docs/product/20-explore-and-things-to-do.md:215 (and 225, 243-244, 508) The request shape in part 3 was
   written as a JSON body. With `GET` it must travel in the query string, and the spec does not say how: `where` and
   `for` are objects, `filters.*` are nested, and `point` (and the device position behind `near_me`, which the
   request table has no field for) would sit in the URL. URLs with query strings are often kept in host, proxy and
   CDN access logs, which works against "Not stored: the position is used for the one request and dropped" (508).
   The API's own logger does not log request URLs today, so nothing breaks yet; it is a contract gap for `pex35`.
   Suggested fix: in part 3 (or in `pex35`'s contract), name the query encoding for nested fields, carry the device
   position in a request header (or rounded), not the query string, and say that access logs drop query strings
   for `/explore`.

## Evidence

`git diff --stat 6a15ea09 6621173d -- docs/`:
```
 docs/product/20-explore-and-things-to-do.md | 6 +++---
 1 file changed, 3 insertions(+), 3 deletions(-)
```

`git diff 681e28c2 6621173d -- docs/product/20-explore-and-things-to-do.md` (same 3 lines as the diff from `6a15ea09`):
```
-The route is `POST /explore` (new, part 7). Tilly calls the same code through `find_things`, not through HTTP.
+The route is `GET /explore` (new, part 7). Tilly calls the same code through `find_things`, not through HTTP.
-| `POST /explore` | **New.** The Explore request in, the Explore reply out (part 3) | Anyone; personal parts for members with consent | `pex44` |
+| `GET /explore` | **New.** The Explore request in, the Explore reply out (part 3) | Anyone; personal parts for members with consent | `pex35` |
-| `GET /feeds/:feed` | **Changed.** Windows from `ranking.window()` | Anyone | `pex44` |
+| `GET /feeds/:feed` | **Changed.** Windows from `ranking.window()` | Anyone | `pex30` |
```

`git grep -n -E "POST /explore|GET /explore|/feeds|pex30|pex35|pex44" -- docs/product/20-explore-and-things-to-do.md`:
```
215:The route is `GET /explore` (new, part 7). Tilly calls the same code through `find_things`, not through HTTP.
365:- **Every result is a card with at least one source.** A card with no source is dropped before sending (test in `pex44`).
411:### `find_things` (`pex44`)
540:| `pex30` | `20261207120000_pex_04_explore.sql` | Plan | The Explore function, the shared window function and their settings |
576:| `ranking.window()` | **New** function: ... Used by Explore, the feeds and Tilly | `pex30` |
577:| `ranking.explore()` | **New** function: the Explore request in, the ordered items with their reason facts out | `pex30` |
578:| `ranking.feed()` | **Changed.** Uses `ranking.window()`, so "tonight" means the same everywhere (G4) | `pex30` |
579:| `app_config` `ranking.explore` | **New** setting: weights per window, ... | `pex30` |
608:| `GET /explore` | **New.** The Explore request in, the Explore reply out (part 3) | Anyone; personal parts for members with consent | `pex35` |
620:| `GET /feeds/:feed` | **Changed.** Windows from `ranking.window()` | Anyone | `pex30` |
622:| `POST /ask` | **Changed.** ... | Anyone | `pex44` |
623:| `POST /plans/:planId/tilly-picks` | **Changed.** ... | Plan members | `pex44` |
774:- **Migration timestamps (settled 3 Dec 2026).** The plan of record wins. Part 7 ... puts `ranking.explore()`, `ranking.window()` and the feed change in `pex30`. `pex44` is Tilly's `find_things` tool ...
```
(Long rows shortened with "..."; nothing that names a row was cut.)
Line 365 names `pex44` for the "drop a card with no source" test. That is Tilly's tool; the rule is part of the
shared reply, so `pex35` may want the same test. It was there before fix2; not a new finding.

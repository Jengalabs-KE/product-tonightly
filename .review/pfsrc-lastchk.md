# Last check: pfsrc, data sources switched on (rows PF15, PF16, PF41)

Findings: 7
Blockers: 0
Majors: 0
Minors: 7 (3 left from the check before, 4 new)
Tests: pass

Verdict: clean. It can land, with one small merge conflict to settle (see "Landing").

Checked: the last fix, branch `...pfsrc-last-review-fixes-cnd25c` at `056639b22`, merged locally into `origin/main`, not pushed:

- into `01bb0f4c5`: clean merge.
- into `90af6932a`, because `main` moved during the check: **one conflict**, settled locally as written under "Landing". This is the merge that counts.

The checker did not write the fix. No source job was switched on and no live feed was read. Every run used made-up answers and made-up names. File and line numbers are those of the fix branch.

## The major of the check before (`.review/pfsrc-c3.md`)

| # | Said | Found |
| --- | --- | --- |
| 1 major: a second host's name can be stored when a Luma title starts with "Hosted by" | Fixed | **Closed.** For every shape it named, no name is stored: a business then a person after a bar, after a dash, and an organiser line with two names |

How it was checked: each shape was run for three nights through the whole nightly run, and every table the job can read was searched, on SQLite and on Postgres. The code before the fix, given the same feeds, stores the name in `discovery_items` and `discovery_item_sources`. With the fix no table holds it. The fix follows the smallest fix that the check asked for: words are kept only after a colon or after the bracket that "(Hosted by" opened.

The new tests are real: with the old `feeds.py`, 23 of them fail; with the fix all pass.

## Did the fix break anything?

No major. Looked at in particular:

- **An approved event whose title changes to "Hosted by <name> - <title>".** The published event keeps its title, stays live, and still becomes cancelled when the new title says so (Postgres, through the writer to `events`, three nights). Only our own stored copy changes: finding 6.
- **The merge with `main` made by the fix.** The four conflicts it settled are right. `search-trends.sh` has the checks of both sides, `searchtrends` never retries exit 1 or 3, and `lu.ma` and `luma.com` are still one address in the takedown and the opt-out list, on top of main's new way of comparing links. Nothing of `main` was lost.
- **The words of the rule** in the README, the switches page and `STATUS.md` match the code, except for findings 4 and 5.

## Minors

Left from the check before. The fix did not touch them; seen again with made-up names:

1. **[minor] `feeds.py:296` (`hosts_named`).** An organiser's opt-out is missed when the name is only in the title and other words follow it. It works when the name is in the organiser line, the main case.
2. **[minor] `normalise.py`, event type.** "... hosted by <name> - founders conference" gets the type "events", not "business".
3. **[minor] `normalise.py`, status, free entry and age label.** A host's own name can set them: a name with "Free", "Cancelled" or "Family" in it.

New:

4. **[minor] `feeds.py:259` (`BETWEEN_NAMES`) and `:272` (`without_hosts`). A name can still stay in two rarer shapes.**
   - Seen: "(Hosted by <business>) with <person>" keeps "with <person>". The same goes for "x", "ft." and a round dot after the bracket.
   - Seen: an organiser line that joins two names with "x", "with" or ";" is not split. A name from it then stays after a colon or bracket. The switches page says no name from the organiser line is kept, so that line is too strong.
   - Why minor: the check before asked to keep the words after the closing bracket, these shapes did the same before this fix, they are rarer than the ones it closed, and a Luma event with no other source waits for a person. The hand-over writes down the first case as a limit, not the second.
   - Smallest fix: add "x", "with", "ft.", "feat.", ";" and the round dot to `BETWEEN_NAMES`.
5. **[minor] `feeds.py:291`. Plain words can be cut from a title.** If the organiser's name is made of ordinary words, each one is taken out: a host "Jazz & Wine" with "Hosted by Jazz & Wine: Wine tasting" gives "tasting". A person sees it before it is shown. The hand-over says so; the switches page does not. Smallest fix: say so on the switches page. Cutting less would let a single first name through.
6. **[minor] `feeds.py:288`. Our stored copy of an approved event can lose its title.** After the title change described above, `discovery_items` holds an empty title while the event stays live. People see the right title. The empty one can stop the same event from another source being matched to it. No second event source is on today. Smallest fix: when the new title is empty and the stored item is live, keep the stored title.
7. **[minor] `feeds.py:259`. A very long organiser line is read slowly**, because the split of names tries each run of spaces many times (half a second for a line of 5,000 characters, and it grows faster than the length). Normal names take no time. Smallest fix: cut the line to 300 characters before splitting it.

## Already on main, not from this work

- `infra/jobs/systemd/test-systemd.sh`: 56 passed, 1 failed ("verify: exit 0 and nothing said about a Plansy unit"). `main` alone gives the same result in this container. This work changes nothing there.
- No other fault was found on `main`. Findings 1 to 7 are all in this work's own code.

## Landing

- **Main merged:** `90af6932a381c10a05430816ee662af75d59a76f`.
- **One conflict:** `services/agents/src/live/page-reader.ts`, the `NEVER_FETCH` list. **Keep main's side whole.** Main now takes the list from `never-read-sites.ts`, which already has `lu.ma`, `luma.com` and `api.lu.ma`. This branch's added line is no longer needed; its added test cases in `live.test.ts` pass with main's list. With that choice the generated list is in step (`test_reader_list.py` passes) and every suite below passes.
- No database migration and no new package.
- The branch name carries a vendor name (decision 146), so rename it when landing. So does the subject of one merge commit on it (`e5516f9`): landing as one squashed commit leaves it out. The notes `.handover/pfsrc.md`, `-fix1`, `-fix2`, `-fix3`, `-last` and `.review/pfsrc-c1.md` to `-c3.md` hold vendor branch names, and `-fix1` a model name. The repository is public, so choose whether to clean them.
- Landing switches the Luma feed and Google Trends on in the committed settings (DECISIONS #53). Nothing is fetched until a person installs the jobs on the server.

## Tests

On the merge with `90af6932a`:

```
services/discovery pytest, SQLite and Postgres, four groups:
  354 passed, 1 skipped, 368 warnings in 17.36s
  382 passed, 322 warnings in 10.33s
  487 passed, 989 warnings in 18.81s
  560 passed, 1954 warnings in 35.38s
  (together 1783 passed, 1 skipped)
services/agents vitest:        Test Files 49 passed (49), Tests 2334 passed (2334)
services/agents typecheck:     tsc --noEmit, exit 0
services/agents lint:          eslint ., exit 0
infra/jobs/test.sh:            infra/jobs tests: 128 passed, 0 failed
infra/monitoring/test.sh:      Result: 89 passed, 0 failed
infra/jobs/systemd:            56 passed, 1 failed (the same on main alone)
ops/tools/tests unittest:      Ran 313 tests in 35.303s  OK (skipped=9)
register_check.py:             OK: 126 sources checked, 0 problem(s)
opscheck.py validate:          OK: 10 data files checked, 0 problem(s)
opscheck.py source-health:     OK: 37 list rows, 20 config sources, 15 database sources checked, 0 problem(s), 29 known gap(s)
scripts/cost-map-check.mjs:    exit 0
```

On the merge with `01bb0f4c5`: discovery 1779 passed, 1 skipped with Postgres (SQLite alone: 1624 passed, 156 skipped); agents 2202 passed, typecheck and lint clean; infra/jobs 128 passed; ops 313 OK.

- Postgres was a throwaway local copy of the project's own database image with all 139 migrations, no stand-ins. The last fix had not run its Postgres half; it passes.
- `services/discovery` has no type checker set up, so there is none to run. The agents package has one, and it is clean.
- The 9 ops skips need a full local database stack. With only the database running, one of those tests cannot build its copy, so the ops tests were run with it stopped.
- Not run: the web, phone and API suites. This work changes nothing there.

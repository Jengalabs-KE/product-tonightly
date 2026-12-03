# pex01, targeted check c1 (after round 2)

Checked: `git diff e4c25193..01ec7c4e` on `oracle/pex01` (tip `01ec7c4e`). The fix is commit `48e2d7f4` (fix2). Reviewer
ran as opus, high, on a Mac seat; a fresh session that did not write the note or the fix. Report only.

```
Round: 2
Findings: 1
Blockers: 0
Majors: 0
1. [low] .handover/pex01-fix2.md:2 The hand-over names the model by its vendor id ("Model and effort I ran as: claude-sonnet-5-5"). Hand-overs elsewhere write the model family only ("sonnet"); the repo's CLAUDE.md rule 8 and the brief's "no tool or vendor name in files you write" ask for no vendor name. Fix: write "sonnet, medium".
Tests: pass
Verdict: minors only
```

## Earlier blockers and majors

| # | Round 2 finding | Now | Evidence |
| --- | --- | --- | --- |
| 1 | [major] Row 13 and C3 said Westgate's film times were barred (under /cinema/); they are on an open /movies/ page | Fixed | Row 13 (line 49) now: "yes for facts and links from the open pages (store, event and /movies/ pages), film titles and times included (they are on /movies/today-lineup); no for the barred paths, among them the booking steps (/seat-plan, /checkout/, /cinema/), which the links on the times lead into". C3 (line 73) no longer says "Westgate bars its /cinema/ pages"; it says the times are on an allowed page and gives "split: yes for Westgate's film titles and times, facts and links only ... ask the founder about a feed and the other cinemas". The two rows agree. Line 87 asks the founder whether cinemas are asked first; line 63 keeps "No reader should be switched on from this note without the founder's word". `grep -n "bars its /cinema/ pages"` and `grep -n "no for the /cinema/ pages (film times)"` print nothing |

The fix breaks nothing: only the two cells and one "Left for the founder" line changed in the note
(`git diff e4c25193..01ec7c4e -- knowledge/`: 3 lines in, 2 out); the rest of the diff is the round 2 report, its
hand-over and the fix2 hand-over. Line 63 ("one site row holds a yes ... row 13") is still right: C3 is a [U] row whose
yes rests on row 13, not a new site. The table still has 46 lines.

## Still open (minors and lows from round 2, not counted again)

- r2 #2 [minor] line 22: Wikimedia API rate-limit numbers missing.
- r2 #3 [minor] line 33: proof for the nine changed addresses lives only in the hand-over.
- r2 #4 [minor] line 49: row 13's terms cell does not set the edge "facts and links only, no copied text, pictures or
  whole lists" or record "Last updated: 25 October 2026". Fix2 widened row 13's "yes" to film titles and times, so this
  edge now covers more; C3 says "facts and links only", row 13 does not. Not made wrong, but worth doing with the rest.
- r2 #5 [low] line 25: MET Norway extra rules.
- r2 #6 [low] line 60: Nairobi Now is a slow source.

## Rules

Docs only; no secrets or personal data; no workflow files; nothing on `main`. The merge commit `4b0f0255` names the
cloud session's branch, which the pipeline assigned; not a finding against this fix.

## Tests

- No test file is in the diff, and none is missing: the change is two table cells and one line of a research note.
- No package changed, so no typecheck applies.
- `timeout 900 python3 ops/tools/opscheck.py validate`: `OK: 8 data files checked, 0 problem(s)`.
- `grep -c '^|' knowledge/research/2026-12-explore-source-facts.md`: `46`.
- Not run: no pnpm install (nothing to build or type-check), no database test, no web fetch (the round 2 review and the
  fix2 hand-over read Westgate's robots.txt and line-up page on 3 and 4 Dec; this check did not re-fetch).

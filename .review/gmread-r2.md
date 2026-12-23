Round: 2
Findings: 3
Blockers: 0
Majors: 0

Reviewed: `oracle/gmread` at 06bd601da against edefa82f2, and merged with `origin/main` at f4032ee60.
Made-up pages and places only. Google was not asked for anything. The source was switched on only
inside a throwaway database, which is dropped.

1. [minor] services/gmaps/tonightly_gmaps/match.py:51 (list: services/ingest/tonightly_ingest/match.py:203) A shared host that is not on the list still counts as the venue's own website. Tried: our "Blue Door" with `m.me/venue_a`, a page "Blue Moor" with `m.me/venue_b`, same spot, both bars: written. The same with `ig.me`, `instagr.am`, `threads.net` and a made-up menu site. It needs an alike name, the same kind, the same spot and the same unlisted host, so it is rare. Smallest fix: add `m.me`, `messenger.com`, `ig.me`, `instagr.am`, `threads.net` and `threads.com` to `SHARED_HOSTS` (the good-for migration already treats them as social hosts), and local listing and menu sites as they are met. Do it before the source is switched on.
2. [minor] services/gmaps/tonightly_gmaps/parse.py:228 Some price ranges are still cut before `price.band()` sees them, and get the lower band. Tried: "KES 2,000–KES 4,000" and "KES 2,000 to 4,000" give 2, the whole label gives 3; "KES 2,000—6,000" (long dash) gives 2, not 3; "$$–$$$" gives 2, the whole label gives no band. "KES 1K–2K" gives 1 either way, so `price.band()` needs a rule for "K" too. The usual form, "KES 1,000–2,000", is right. None of these forms has been seen on a real page. Smallest fix: give `price.band()` the whole label after "Price:", cut only at " · ".
3. [minor] services/gmaps/tonightly_gmaps/job.py:437 An opt-out given as a full link is missed when it is written a little differently from ours. Tried, with our Instagram held as `https://www.instagram.com/testrooftop`: opt-outs `https://www.instagram.com/testrooftop/` (last slash) and `https://instagram.com/testrooftop` (no www), scope `url`: written both times. This is the rule used across the repository (the vendor importer and four database functions), so it is not new here. Until it is fixed, staff should enter the handle or the venue, which work. Smallest fix: drop the scheme, "www." and the last slash on both sides, in one shared rule.

Tests: pass
Verdict: minors only

## Round 1's blocker and majors, repeated

| Round 1 | Result | Its failing input, again | My own inputs |
| --- | --- | --- | --- |
| 1 blocker, wrong match | Fixed | Instagram and Facebook links, four name pairs ("Blue Door"/"Blue Moor" and three more): all to the unsure list, none written. In a result list too: not opened | Upper case with a port, `wa.me`, `sites.google.com`: unsure. A real own site still proves an alike name. Hosts not on the list: finding 1 |
| 2 major, price | Fixed | "$20–30", "$10-20", "$100+", "€10–20": no band | "$1–10", "US$ 20–30", "20–30 €" and "$ 20–30" with odd spaces: no band. "$" to "$$$$" still 1 to 4. Other forms: finding 2 |
| 3 major, opt-outs | Fixed | Page name, page Google ID, "@testrooftop" against the website and against the Instagram field: none written; no page asked when it is known beforehand | Name with accents and odd spaces, our own ID, feature ID beside a `ChIJ` ID, handle seen only on the page, outside ID in other letters: none written. Unrelated opt-out: written, as it should be. Full links: finding 3 |
| 4 major, takedown | Fixed | Real command, unknown `ChIJ` ID: exit 1, "no place of ours found, use --place" | Real command: unknown place: exit 1 (a raw database error, nothing listed). Held feature ID, and `--place`: exit 0, all three kinds of row gone, not read again |
| 5 major, kill switch | Fixed | Paused during page 2 of 12: 2 pages asked, run ends, real and dry run. All taken down during page 2: 2 pages asked, 10 skipped | Paused while a stored place without a rating is read (real database): nothing touched. Takedown while the page is read (real database): nothing stored. Database lost mid-run: run ends with an error, nothing written |

Known and written down, not counted: a takedown listed only under a `ChIJ` ID does not stop a page that
shows only a feature ID (tried: written). The command now says so and fails.

## Did the fix open a new gap?

- No blocker or major found in the whole change, read again. The three checks run after the wait and right before the write.
- **The new query works.** `with_handles` had never met a database. I ran the job's real SQL against one built from the merged migrations: source, opt-outs, takedowns, targets, handles, neighbours, write, `takedown`, `purge`. A second run a week later updated the rows and doubled none. No shown value changed and no field value was written.
- As shipped the source is paused: a run says "SKIPPED" and asks nothing. This branch changes no migration, nothing in `infra/` and no workflow.
- With the job's own check taken away, the database accepts an update of a stored row with no rating while paused. The job now checks just before the write, so only an instant is left. The hand-over says this.
- Repo rules: no secret, site address or AI credit found in the diff or the commit messages.

## Still open from round 1

Findings 6 to 16 (ten minor, one low) were not part of the fix and are unchanged. Before switching on, take
8 (damaged state file), 9 (failures end with exit 0), 10 (some walls missed) and 11 (a neighbour's rating) first.
The vendor importer has round 1's finding 1 too (`importer.py`, website compared by host only); it is off today.

**It will not collect anything yet.** Its one trial met Google's "limited view" and stopped. Whether that is a
wall is Nilay's call. Landing this gives the reader, not the hours and ratings.

## Merge with main

Clean: `git merge-tree` of `origin/main` f4032ee60 and `oracle/gmread` 06bd601da gives no conflict. Both change
`docs/runbooks/scheduled-jobs.md`, in different places. Nothing to resolve.

## Tests run

Through the heavy gate: `services/gmaps` tests on the branch, 257 passed; on the merged tree, 257 passed.
`ruff check services/gmaps`: all checks passed. My probes (23 tests and one database script) are not in the
repository. Not run: the image build, a real page, and the full suite (the brief asks for the diff only).

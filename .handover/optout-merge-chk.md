# OPTOUT-MERGE-CHK hand-over

Status: finished
Model: opus, effort: high (as the brief set it)
Branch: `claude/optout-merge-chk-n7zryo`

## Result

**0 blockers, 1 major, 2 minors. Not ready to land until the major is fixed or Nilay accepts it.** The full report is `.review/optout-merge-chk.md`.

- **The major:** main's discovery list and Ask ignored every parameter of an opt-out link. On the branch, a parameter the rule does not know makes the opt-out cover less: not the same page with another unknown parameter, and not the pages below it. The hand-over of the merge names only "another `id`", which is narrower than what I found.
- **Against `optout-land`:** nothing is lost but one rare old address form (finding 2).

## What changed

Only two files: this one and the report. No code, no source setting. The merges were local and not pushed.

## Shas

- Checked: `30991a80d` (`claude/optout-merge-uiu21d`), `b8bd393e7` (`oracle/optout-land`).
- Main at the start: `1a34c5bd438a3c882160a0659b633ad677c3f336`. All suites ran on the merge with this one.
- Main at the end: `6a33335509e431abfaa4a3a45369fe1a5646e189`. Merged too; only `STATUS.md` conflicts. The tests it could affect were run again.

## Tests run

The full list is in the report. The main lines:

```
discovery:           2514 passed, 1 skipped
ingest:              1162 passed
agents:              Test Files 52 passed (52), Tests 2653 passed (2653)
admin database:      Test Files 8 passed (8), Tests 156 passed (156)
SQL:                 71 files, 5740 ok, 0 not ok
API, six parts:      332, 282, 260, 353, 280 and 378 passed; 1 failed (part 3 is its second run)
API modules:         ask 119, whatsapp 82 and 29 offline, takes 143, seen 20, freshness 20, editorial 6, advisory 39, consents 31: all passed
```

Three tests fail on the merge and on main alike: one in `plans-late-close.test.ts` (the known evening failure), one in meetup, one in nairobi_listings. In the first run of API part 3, two tests of `guest-pitch-ask.test.ts` failed because of a random made-up name; they passed in the next two runs.

## Done when

- Every way of writing a link that either blocked is still blocked: checked. Yes against `optout-land`, but for finding 2. **No** against main (finding 1).
- `.handover/optout-merge.md` and its "Please decide" read: done. I agree with its point; it does not cover finding 1.
- Merged locally with main, sha given, not pushed: done.
- Tests of each changed package, all API module tests with their own settings, type checks: done.
- No source switched on or off: done.
- Report with counts and "Tests:" at the top, no steps to abuse anything: done.

## Known limits

- The comparison used made-up links, 120,000 pairs in Python and TypeScript and 2,100 in the database. It shows what kinds of links are lost, not how often staff type them.
- The fix I suggest for finding 1 was not tried.
- Not run: browser tests, a real discovery run, the importers in their containers.

## What is left

- Fix finding 1 or get Nilay's yes to it. Then one short check of that change.
- When landing: keep both sides in `STATUS.md`, and decide if the older reports that list open gaps should land (finding 3).

## Founder said

nothing

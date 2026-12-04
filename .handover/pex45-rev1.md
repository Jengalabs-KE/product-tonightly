# Hand-over: pex45, review round 1

Status: finished

Model: opus, effort: high
Branch: `claude/pex45-rev1-a1-hw9c4r` (from `oracle/pex45` at bc31a66f)
Started and finished: 2026-12-04 UTC.

## Result

Report: `.review/pex45-r1.md`

```
Round: 1
Findings: 18
Blockers: 0
Majors: 6
Tests: pass
Verdict: fix needed
```

The host guard holds: no refused host is ever called, and removing either guard fails tests. The page judge does not hold up in normal use.

## The six majors

1. "Sales ended", "Online sales closed" and "Registration closed" count as "event over", so a live event leaves the answer.
2. On a listing or news page, a cancelled neighbour listing or a notice at the top takes out the stored event. The build's test for this only passes because of 300 filler paragraphs.
3. A place or thing to do is removed as "cancelled" when its own site mentions a cancelled event.
4. "Cancelled and tickets will be refunded" (one sentence) is missed, so the cancelled card stays.
5. A start with no offset, or a date-only start, in the page's JSON-LD gives a false "changed", with a less precise date for the change rules to write back.
6. Doc 20 gives `pex45` the `item_rechecks` migration and purge path, the `tilly.reader` setting row, pages cost booking and logging. The plan row's paths hold only the code file and tests, and no row owns these or the wiring. Needs a plan row.

## Done when

- Cancelled leaves the answer: met for the tested wording, missed for common wordings (findings 1 to 4).
- Social hosts never called (spy): met; proved by mutation.

## What I did

- Read the diff, the build hand-over, doc 20 part 5 and the part 7 rows for `pex45`, the plan row and decision 19, and `page-reader.ts`.
- Ran the brief's four commands (output in the report).
- Probed with a temporary test file (22 cases) and two temporary guard mutations. All were removed or reverted; the working tree was clean before committing.

## Files changed

- `.review/pex45-r1.md` (new)
- `.handover/pex45-rev1.md` (new)

Nothing else. Report only; nothing was fixed.

## Not checked

- Live pages (no web calls, as the brief says). The probe wordings are my own examples, not copied from real sites.
- The full test suite, database tests, CI (not asked for).

## Founder said

Nothing. Nilay did not type in this session.

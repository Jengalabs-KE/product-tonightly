# pxrep2-p1: new safety concerns always reach staff

Status: finished

Model: Opus, effort medium.
Base: main at `f58ce8595`. Branch `oracle/pxrep2-p1-a1`, not pushed.
Source: `.review/pxrep-c2.md`, findings 1 to 6.

## Founder said

Nothing was said in this session.

## Result

Findings 1 to 5 were all still open on main. All five are fixed, each with a test that failed first. Finding 6 is Nilay's choice: listed below, not built. One case next to finding 1 is not covered ("Something else"): see choice 1.

There is no database step, so no number to give at landing. The report form is not changed.

## What changed

1. **A new safety concern about a place or event, within 24 hours of a decided report** (`apps/api/src/modules/listings/routes.ts`). It is a repeat only when its whole words were already on the decided safety report. Part of the old words, or no words at all, now makes a new report.
2. **Another person's words saved while the queue is read** (`apps/api/src/modules/takes/moderation.ts`, `contract.ts`). A decision now names the other reports that were on screen, each with its version (`alsoRead`). Only those can be settled with it, and only if they have not changed. This also covers reports hidden by the queue's filter or limit, a hide, and an item that is gone.
3. **An appeal that is won** (same file). Words added after a hide mark that report as not decided. When the appeal is won, that report is open again in the queue; the others close as before. While the hide stands, the item stays held.
4. **A party report without words** (`apps/api/src/modules/parties/routes.ts`). It is dropped only when the same message was sent before, not when its reason stands inside earlier words. Harassment then gets its one-hour first look.
5. **A full report** (`apps/api/src/lib/report-note.ts`). Words about harm (a threat, harassment) still fit up to 6,000 characters and set the first look. The database allows 8,000; the rest is kept for a report that becomes more serious. Past 6,000 the person is told, as before.

## For whoever lands it

- **The staff decision request changed.** `version` is now one time, not two, and `alsoRead` is new. Without `alsoRead`, a decision settles only its own report. No screen calls this route today (searched), so nothing else has to change with it.
- A staff screen built later must send `alsoRead` for the other reports it shows on the same item.

## Tests

Made-up data, on a database of my own built from all 145 migrations, dropped at the end. `fastsetup db create` refuses this project ("needs no test database"), so I used the repository's own script, `apps/api/scripts/test-db.sh`.

Before the fixes:

```
listings and parties                Tests  3 failed | 58 passed (61)
takes moderation                    Tests  5 failed | 51 passed (56)
parties, "a report that grows"      Tests  2 failed | 3 passed | 25 skipped (30)
```

The third line is the party tests again, on the old code, after I corrected one of them: its report was not quite full, so it had passed at first.

After:

```
listings, parties (4 files)         Test Files  4 passed (4)    Tests  67 passed (67)
takes: moderation, text-hold,
  trust, social                     Test Files  4 passed (4)    Tests  81 passed (81)
route-table                         Test Files  1 passed (1)    Tests  11 passed (11)
```

Type check of the API: exit 0. Lint of the changed folders and test files: exit 0.

**Existing tests I changed:**

- One place test expected that a safety concern without words is not filed after a decision. That is the fault in finding 1. It now sends the same words for the repeat, and checks that one without words is filed.
- Five Takes tests now also send the reports that were on screen. What they expect is the same.

Not run: the full suites, the console, web and phone tests (no file there changed), a browser, a phone, any deploy.

## Done when

- **Each item has a test that failed first and passes now: yes** for 1 to 5. Finding 6 is a choice, not built.
- **No existing test was weakened: yes**, with the changes named above.
- **What was not reached, and Nilay's choices: listed below.**

## Choices for Nilay

1. **"Something else" on a place within 24 hours of a decided report.** Someone who picks "Something else" and writes "someone was hurt here" is still told to wait a day, and staff do not see it. Only the reason "Safety concern" passes the wait. Filing new words under "Something else" too would close this; it changes the one-day rule and may bring staff more reports. I suggest doing it.
2. **A legal notice added to one's own threat report (finding 6).** The report becomes the founder's, so a moderator cannot hide the Take. The review's safest choice: moderators may hide it at once, and the founder still makes the final decision.

## Not reached

- Safety words (not harm) on a report that is already full are still refused, and the person is told. This takes about seven full-length messages from one person.
- The limit of ten new reports a day on places and events also counts safety concerns. Past it, the person is told.
- The appeal list still does not show the report's words. They stay in the queue.

## Line for STATUS.md

> ## 23 Dec 2026: new safety concerns always reach staff (pxrep2-p1), built, waiting for review
>
> A new safety concern after a decided report is filed. A staff decision or a won appeal never closes words staff did not read. Party reasons without words are kept, and a full report still takes words about harm. No database step. Two choices for Nilay in `.handover/pxrep2-p1.md`.

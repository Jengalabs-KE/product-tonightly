# pxvia1-fix1: repair of pxvia1 round 1

Status: finished
Model and effort: sonnet, medium. Branch: the one this session was given, from the build branch of pxvia1 (ac3ea67fe) with origin/main 467162255 merged in. The round 1 check is in `.review/pxvia1-r1.md`. No database step. `services/discovery` was not changed.

## What changed

1. **Finding 1.** A partner's link is given only when the partner is the event's only source, or when the link is on the same site as the partner's feed. Else the name stands without a link. "Only source" counts every source of the event, a switched-off one too. "Same site" means the same whole domain; names under shared hosting count as separate sites. The older conditions stay (the partner sent a ticket link, and no other partner or the venue did).
2. **Finding 2.** Each opt-out and each link is worked out once. The list of events no longer carries the source: no card shows it. In the contract, `source` moved from the card to the event.
3. **Finding 4.** Names ending in `.lan`, `.corp`, `.home.arpa` and `.localdomain` are refused, the ticket link included.
4. **Finding 5.** Only text is a credit.
5. **Findings 3 and 6.** Two rows in `docs/OPEN-ITEMS.md`, each with "Before a letter is sent".

**One new package** for the API: `tldts` 7.6.3, to know where a domain begins. It was already in the lock file (used by a test tool), and is free. `apps/api/package.json` and three lines of the lock file changed.

**Older tests:** one test in `apps/api/test/contract/event-source.test.ts` changed on purpose: it asked for the source in the list of events, which now leaves it out. Those two lines are gone, one more like them on an event with no credit is gone too, and the test's title says "on its page". A new test checks that the list has no source. No other older test was changed.

## Tests run

| What | Count |
| --- | --- |
| Contracts, whole | Test Files 30 passed (30), Tests 379 passed (379) |
| API, 45 files on events and sources, database built fresh | Test Files 45 passed (45), Tests 668 passed (668) |
| Whole website, with the size check, once | Test Files 233 passed (233), Tests 3119 passed (3119). First screens: 67 measured, 0 over 300.0 KB; biggest /plans/… at 299.7 KB |
| Website, events pages (their own config) | Test Files 4 passed (4), Tests 25 passed (25) |
| Phone, event tests | Test Files 1 passed (1), Tests 6 passed (6) |
| Whole phone app, once | Test Files 195 passed (195), Tests 3091 passed, 2 skipped (3093) |
| Types and lint: contracts, api, web, mobile | clean |

New tests against the old source: API `Tests 13 failed | 14 passed (27)` (the 13 are the new ones), contracts `Tests 1 failed | 11 passed (12)` (the new one). Every new test is red without the change.

## Done when

- Finding 1 closed with tests: yes. A partner joins a listing another source made first; an event staff approved, or changed, before; two listings merged by staff; a partner alone; a partner's site under another name of the same domain.
- Finding 2 closed with tests: yes. One counts the calls (opt-outs plus links); one checks the list.
- Finding 4 closed with tests: yes. Finding 5 closed with tests: yes.
- Findings 3 and 6 are rows: yes.
- Counts are here: yes.
- Pushed, and no test runs any more: yes. The local database and Docker are stopped.

## Known limits

- A partner that is the only source still keeps a link on another site, as the task asks. So a link that staff changed by hand on such an event is shown under the partner's name.
- The same holds if the other source's record was deleted from an event and its link stayed.
- More partner events now show a name and no link (the row for finding 6).
- The "joins" tests add the partner's sighting as the reader does; the reader itself was not run.
- No real phone, no screen reader, no browser look: no screen changed.
- The branch name this session was given breaks repository rule 8, and the merge commit 407fb3454 carries that name in its default message. It was already pushed, so it is not rewritten. Reword it at landing if the history must not hold it.

## Left

Nothing in this piece. Next: round 2 of the check.

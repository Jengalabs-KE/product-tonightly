# pxvia1-fix2: the extra repair of pxvia1

Status: finished
Model and effort: opus, medium. Branch: the one this session was given, from the repair branch of pxvia1 (8c6967372) with origin/main 31dbdfc merged in. The check it answers is in `.review/pxvia1-r2.md`. No database step. `services/discovery` was read, not changed.

## What changed

1. **Findings 1 and 2** (`apps/api/src/modules/places/event-source.ts`). A partner's link is given only when the event's link is the very one that the reader's store keeps with that partner's own find for this event. This takes the place of "alone" and "the same site". No find, or two finds of one partner that differ: the name without a link. The older conditions stay: the partner sent a ticket link, and no other partner or the venue sent one.
2. **The package `tldts` is gone.** `apps/api/package.json` and `pnpm-lock.yaml` are as on main.
3. **Finding 3** (`apps/api/src/lib/venue-guard.ts`). The rule for testers now covers one source as well as lists. The name stays. The link stays only when the venue and the link are both made-up.
4. **Finding 4** (`packages/contracts/src/listings.ts`). Names ending in `.intranet`, `.home` and `.private` are refused, the ticket link included.
5. **Finding 5.** The row "pxvia1 round 1, #6" in `docs/OPEN-ITEMS.md` has new words. What is left: a partner's event whose listing holds somebody else's link.
6. **Finding 6.** The branch name is out of `.handover/pxvia1.md`. The old merge commit 407fb3454 still has it in its message: land this as one commit with its own message.

## The 43 orders

`apps/api/test/contract/event-source-orders.test.ts`, numbered 1 to 43, each title says what is shown. The real reader and writer run through `apps/api/test/reader/reader.py`; the staff steps are the real console actions; what is read is the public event page. Made-up data, no network.

- The check's table groups its 43 tries in rows and does not number them. Every row is here. The split into 43 is mine.
- One row reads differently now, as the check said it would: a partner with its tickets on another site keeps its own link when a ticket site joins (order 8).
- Four more tests: the find is missing, there twice with another link, there twice with no link, or for another event.
- This test file needs `uv` on the machine, as the reader's own tests do. Without it the file fails and says so.

## Red without the change

Each on a fresh database.

| Tried with | Result |
| --- | --- |
| The rule as it was at 8c6967372, the three source test files | Tests 19 failed, 56 passed (75). Of the orders: 4, 8, 14, 17, 18, 19, 21, 22, 28, 29 |
| The tester guard as it was | Tests 2 failed, 73 passed (75) |
| Only the word added to the guard's list, no branch for one source | Tests 1 failed, 74 passed (75): the new one |
| The link endings as they were | Tests 1 failed, 11 passed (12) |

**The other 33 orders were already right at 8c6967372, so they are not red against it.** To show that they do test something, the rule was broken in three other ways: the link always given when the partner sent one, the event's link always given, and no partner's link ever given. Every one of the 43 is red in at least one of these.

## Tests of the older rule that changed

`apps/api/test/event-source.test.ts`
- The made-up partner sighting now also has the link kept with its find. Without it no partner's link is ever given. No expectation changed there.
- "is given on the partner's own site only; alone, the partner's link stands": replaced. It asked for "alone" and "same site", which are gone.
- "judges a site by its whole domain, never by a part of a name": removed. No site is judged any more. New tests refuse a link on the partner's own site that is not the one it sent.

`apps/api/test/contract/event-source.test.ts`
- The helpers `fromPartner` and `joins` put the partner's find in the reader's store too, and the file deletes these finds at its end.
- "a partner alone keeps its link on another site, until a second source joins": now it keeps it after that too, because it is the partner's own link.
- "a partner's own site under another name of the same domain is still its site": replaced by "a link on the partner's own site is not enough: it must be the one the partner sent".

`packages/contracts/test/listings.test.ts`: the new endings were added to the list. `apps/api/test/venue-guard.test.ts`: one test added, none changed.

## Tests run

| What | Count |
| --- | --- |
| Contracts, whole | Test Files 30 passed (30), Tests 379 passed (379) |
| Whole API, part 1 of 4, fresh database | Test Files 46 passed (46), Tests 663 passed (663) |
| Part 2 of 4, first run | Test Files 1 failed, 45 passed (46), Tests 2 failed, 624 passed, 5 expected fail (631). See below |
| Part 2 of 4, again, fresh database | Test Files 46 passed (46), Tests 626 passed, 5 expected fail (631) |
| Part 3 of 4, fresh database | Test Files 46 passed (46), Tests 773 passed, 4 expected fail (777) |
| Part 4 of 4, fresh database | Test Files 45 passed (45), Tests 629 passed (629) |
| Website, events pages (their own config) | Test Files 4 passed (4), Tests 25 passed (25) |
| Phone, event tests | Test Files 1 passed (1), Tests 6 passed (6) |
| Size check, once | First screens: 67 measured, 0 over 300.0 KB; biggest /plans/… at 299.7 KB |
| Types: contracts, API, website, phone | clean |
| Lint: contracts, API | clean (website and phone: no file changed here, not run) |

**The two red ones in part 2** are in `apps/api/test/guests/guest-pitch-ask.test.ts`, which this work does not touch. The first looks for the text "123" anywhere in the answer, and a random made-up id had "1123" in it. The second failed because the first stopped before it put its stand-in back. The file alone, twice on fresh databases: Tests 23 passed (23), both times. It will happen again by chance. The file is not mine, so it is as it was.

## Done when

- Findings 1 and 2 closed with tests: yes. Finding 3 closed with its test: yes. Finding 4 closed with its test: yes.
- Findings 5 and 6: done. They are words, so there is no test. Finding 6 also needs the landing as one commit.
- Counts are here: yes. Pushed, and no test runs any more: yes. The local database and Docker are stopped.

## Known limits

- An event that staff have just published shows the partner's name without a link until the reader's next round, normally 15 minutes: only then does the reader tie its find to the listing.
- When the venue or a second partner also sent a link, the partner's name has no link, even where the event's link is the partner's own (orders 30 to 32, 35 and 37). The check's table asks for this.
- The links are compared letter by letter. If staff change even the end of a link, it is no longer the partner's.
- The orders run with a low bar for publishing, set in the test: they are about the link, not about scores.
- No real partner feed, no real phone and no browser look. The speed with many opt-outs was not measured again; the new look-up for one event took under a millisecond on the small test database.

## Left

- Land as one commit.
- For whoever owns the guest tests: make that test look for the planted words only, not for "123" in random ids.

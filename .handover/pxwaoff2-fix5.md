# pxwaoff2-fix5: a venue's no holds also for a request that was already open

Status: finished

Ran as: opus, effort medium (as the brief sets it). Started from `d049054ee`, joined with `origin/main` (c4c1100f9). One conflict, in `docs/OPEN-ITEMS.md`: each side had taken out other rows, and all of those are out. WhatsApp and `WA_PEOPLE_FLOW` stay off. Only the pretend host was used, with made-up people, venues and numbers.

**In short:** the major is closed. Minors 1, 3 and 4 are closed. Minor 2 is closed in the code; its half in SQL needs a database step and has its row. In 84 random orders no message went after a no.

## Founder said

(nothing)

## What changed

1. **The major** (`services/whatsapp/src/flows/venue.ts`, `gateway.ts`). A venue's no ends its open requests, whatever number they were sent to. The two tried lines are in. The tests asked for a little more:
   - A STOP from the number the venue has left ends what is open there. The venue stays on at its new number.
   - A venue that moves to a number that had sent STOP is off, so its open request ends, too.
   - A second no to a venue that is off already also ends what is still open.
   - Words that were held back end with the no. The random orders found this one: they could go after a later START.
   - While the no still waits to be carried out, nothing goes to the old number either (`runtime.ts`, `waits.ts` in `apps/api/src/modules/whatsapp/`).
2. **Minor 1** (`routes.ts`). The page's off is tried again by itself when it meets staff's step.
3. **Minor 2** (`adapters.ts`, `verifyClaim`). A new owner counts as a change of owner also when the old owner's account is gone. The console's step in SQL is not changed: row in `docs/OPEN-ITEMS.md`.
4. **Minor 3** (`persist.ts`). An "on" that the page says while its off is being saved stays.
5. **Minor 4**. README points 41 and 42 say what is so. Points 43 and 44 are new.

No switch, no settings file, no database step, no new package. No older test was changed.

## Tests

On this work, all right. Each part ran on its own fresh copy of a database built from all 171 migrations.

```
services/whatsapp, whole                          Test Files  32 passed (32)   Tests  952 passed (952)
API, WhatsApp: every-on                           Test Files  1 passed (1)     Tests  74 passed (74)
API, WhatsApp: no-table                           Test Files  1 passed (1)     Tests  19 passed (19)
API, WhatsApp: random-order                       Test Files  1 passed (1)     Tests  7 passed (7)
API, WhatsApp: moved-open (new), two-venues,
  off-holds                                       Test Files  3 passed (3)     Tests  60 passed (60)
API, WhatsApp: the other 15 files                 Test Files  15 passed (15)   Tests  207 passed (207)
API, WhatsApp: 1:1 plan flow, with SQL            Test Files  6 passed (6)     Tests  53 passed (53)
API, consents and privacy, and venue-guard        Test Files  8 passed (8)     Tests  141 passed (141)
API, the consents module's own                    Test Files  1 passed (1)     Tests  31 passed (31)
```

Types: `api` and `services/whatsapp` clean. Lint: `services/whatsapp` and the WhatsApp part of `api` clean.

**Random orders with open requests before each change of number:** 84 runs from 42 starts, half at noon, half at the true time. The checker's own probe is not in the repository, so this one was written anew from its description (`test/moved-open.test.ts`; `MOVED_SEEDS=1-42` runs it again; three starts run always).

```
six parts                                         Tests  14 passed | 13 skipped (27), each
messages after a no: 0, in 14,065 looks at a request after a no
requests: 1,149; messages that rightly went on after a move without a no: 163
```

Earlier rounds of it were red. All but one of those were mistakes in the test's own book-keeping (when a new number is the venue's; made-up numbers used twice by runs side by side). One was real: the held-back words above.

New tests on the source of `d049054ee` (red, as they should be):

```
left-number (services/whatsapp)                   Tests  10 failed | 5 passed (15)
moved-open, by hand and the minors                Tests  9 failed | 4 passed | 6 skipped (19)
moved-open, random orders, starts 1 to 9          Tests  8 failed | 10 passed (18, in three parts)
```

The new ones that pass there guard what was right already: no no and the messages come, the page's off, a venue next door, a STOP from the old number while the number is still stopped, the first owner of a venue. So not every new test is red without the change.

Not run: the rest of the api, `services/notify`, web, phone, admin, site, the database's own SQL tests, the bundle, a real phone or the real host.

## Done when

| Asked | Now |
| --- | --- |
| 1, the major, closed with tests | Yes: `left-number.test.ts`, `moved-open.test.ts` |
| 2, minors 1 and 3 | Closed with tests |
| 2, minor 2 | Closed in the code with a test; the SQL half has its row |
| Minor 4, the words | Yes |
| At least 80 random runs, no message after a no | Yes: 84, 0 |
| Counts are in this file | Yes |
| Pushed | Yes, on this session's branch |
| No test runs any more | Yes; the local database is stopped, too |

## Known limits

1. A no from a number that is not the venue's yet counts for the venue once the move to that number is carried out, not while that still waits (row in `docs/OPEN-ITEMS.md`).
2. "STOP to either number" in the brief was read both ways: to either of our numbers, and from the old or the new number of the venue. A STOP from the old number does not turn the venue off at its new one, since the old number may be somebody else's by now.
3. When the page's off and staff's step meet, the database may still end staff's step. Staff can press again.
4. The limits of `.handover/pxwaoff2-fix4.md` still stand.

## Left

- The two new rows in `docs/OPEN-ITEMS.md`, and the older ones of pxwaoff2.
- A check by somebody who did not write this.

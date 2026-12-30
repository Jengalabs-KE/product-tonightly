# pxwaoff2-fix4: a venue's no on WhatsApp holds, repair of round 4

Status: finished

Ran as: opus, effort medium (as the brief sets it). Started from `origin/claude/pxwaoff2-fix3-g2aoxq` (8e0cdfa37), with `origin/main` merged in. Tests ran on 3b4d8abc5; after it only this file changed. WhatsApp and `WA_PEOPLE_FLOW` stay off. Only the pretend host was used, with made-up people, venues and numbers.

**In short:** both majors and all three minors are closed, each with tests. The list of every place that can turn a venue on, or change why it is off, has 14 lines, and each has a test. No database step, no switch, no settings file.

## Founder said

(nothing)

## What changed

1. **Major 1, a code that comes in a second time** (`adapters.ts`, `waits.ts`, `routes.ts`, all in `apps/api/src/modules/whatsapp/`).
   - The page's off now also takes back the yes of the venue's codes. A used code gives a yes only while that yes still stands.
   - `routes.ts` had to change for this. Without it, an off could not be seen for a venue that has no saved row yet.
2. **Major 2, an off in the very moment the worker handles the same venue** (`jobs.ts`, `persist.ts`).
   - A: the venue's row is read inside the unit of work. The save itself locks the row, sees an off that it did not know of, and never writes over it. The tiny gap that the check named is closed.
   - B: a STOP that is saved leaves the page's or a new owner's reason. This closes limit 3 of round 3.
   - What a page said, on or off, is carried out before a message from that number is read.
3. **Minor 1, a number that is no longer needed** (`jobs.ts`; `windows.ts` and `retention.ts` in `services/whatsapp`). It is forgotten when the last venue on it goes off and its account is gone. The 24-hour window of the people line is closed when a number is kept only for a venue.
4. **Minor 2, a page that says "on" while nothing goes** (`jobs.ts`). A STOP now always marks the venue. Tried in all 96 orders of job and restart: never on after a STOP without the venue's own START to the venue number. The row "a venue on again at a restart" in `docs/OPEN-ITEMS.md` is closed by the same change and taken out.
5. **Minor 3, the random test and the hour** (`random-order.test.ts`). Each venue start runs with the clock at noon and with the true time. The question that round 3 left out for a venue turned on again is asked now.
6. **The list**: `apps/api/src/modules/whatsapp/README.md`, "Every place that can turn a venue on, or change why it is off". A test reads the source and fails when a place is not in the list.

No older test was taken out or made weaker.

## Tests

On this work, all right. Database tests ran on throw-away databases built from all 170 migrations.

```
every-on (new), three parts                       Tests  34 passed | 40 skipped (74)
                                                  Tests  33 passed | 41 skipped (74)
                                                  Tests   7 passed | 67 skipped (74)
The table, off in the app                         Tests  4 passed | 15 skipped (19)
The table, STOP                                   Tests  4 passed | 15 skipped (19)
The table, account to be deleted                  Tests  4 passed | 15 skipped (19)
The table, account gone                           Tests  4 passed | 15 skipped (19)
The table, venues, three parts                    Tests  1 passed | 18 skipped (19), each
random-order, venues at noon                      Tests  3 passed | 4 skipped (7)
random-order, venues at the true time             Tests  3 passed | 4 skipped (7)
random-order, people                              Tests  1 passed | 6 skipped (7)
random-order, other starts 31 and 47              Tests  3 passed (3), each
The other WhatsApp files of the api               Test Files  6 passed (6)     Tests  87 passed (87)
                                                  Test Files  6 passed (6)     Tests  75 passed (75)
                                                  Test Files  5 passed (5)     Tests  86 passed (86)
1:1 plan flow, with SQL                           Test Files  6 passed (6)     Tests  53 passed (53)
services/whatsapp, whole                          Test Files  31 passed (31)   Tests  937 passed (937)
services/notify, without a database               Test Files  18 passed (18)   Tests  292 passed (292)
services/notify, with a database                  Test Files  10 passed (10)   Tests  132 passed (132)
```

The "skipped" ones are the other parts of the same file; together the parts run every test.

`services/whatsapp` had one failure in an earlier run: "a random run of 400 mixed inputs" in `test/people/machine.test.ts` took longer than its 5 seconds while many runs shared the machine. That file is not changed here. The count above is the whole set run again, alone.

The rest of the api, in 16 parts, all passed (files / tests; "expected" are tests that are marked to fail):

```
12/182   12/112 + 2 expected   12/177   12/158 + 2 expected
11/174 + 1 expected   11/140 + 2 expected   11/147 + 2 expected   11/168
11/218   11/196   11/184   11/101   11/236   11/198   11/96   11/130
takes 11/155   ask 20/191   seen 2/20   consents 1/31   editorial 1/6   freshness 2/20   advisory 3/39
```

Types and lint: `api`, `services/whatsapp` and `services/notify` clean. The api bundle builds.

New tests on the source of round 3 (red, as they should be):

```
every-on, groups 1 to 3                           Tests   7 failed | 11 passed
every-on, groups 4, 5, 9 and a page's yes + STOP  Tests  13 failed | 7 passed
every-on, groups 6 to 8                           Tests  11 failed | 22 passed
two-venues                                        Tests   2 failed | 18 passed (20)
```

The groups 6 to 8 ran there before the test clock was made to move. The ones that pass there guard what was right already.

One guard taken out at a time, on `every-on` (the groups it belongs to):

```
A used code is not asked if its yes stands        1 failed | 7 passed
The page's off leaves the yes of the codes        4 failed | 10 passed
The save lets a yes over an off                   4 failed | 18 passed
The save lets a STOP over the page's word         9 failed | 8 passed
The first yes, with no row yet, is not checked    1 failed | 5 passed
A page's "on" does not ask if the yes is held     1 failed
The save does not wait for the codes              1 failed | 6 passed
The page's "on" is not carried out first          1 failed | 3 passed
```

Not run: web, phone, admin, site, the database's own SQL tests, the health check, a real phone or the real host. The two new tests in `shared-number.test.ts` and the changed random orders were not run on the old source.

## Done when

| Asked | Now |
| --- | --- |
| Both majors closed with tests | Yes: `every-on.test.ts`, groups 1, 2, 4 and 7 |
| The list has no line without a test | Yes: 14 lines, each with its group; the last test guards that the list is whole |
| Counts are in this file | Yes |
| Pushed | Yes, `claude/pxwaoff2-fix4-2iluvs` |
| No test runs any more | Yes, looked at after the last run |

## Known limits

1. Two venues on one number, STOP, then START to the venue number: one of the two turns on, or none when the one that speaks for the number is off on its page. The pages say what is so, and turn the rest on. It errs to no (row in OPEN-ITEMS).
2. A message sent in the same second as the page's off can get no answer. It errs to no.
3. The venue terms are still a draft. They count as final only inside the tests, so no code gives a yes today.
4. Limits 4 and 5 of `.handover/pxwaoff2-fix3.md` still stand. Its limits 2 and 3 are closed.

## Left

- The rows in `docs/OPEN-ITEMS.md`.
- `people.migration.sql` must move into `supabase/migrations` before `WA_PEOPLE_FLOW=1` (row in OPEN-ITEMS).

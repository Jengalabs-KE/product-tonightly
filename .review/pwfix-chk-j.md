# pwfix-chk-j, round 1: takedowns, pause and console facts

Tests: pass

| Fix | Branch | Commit | Blockers | Majors | Minors |
|---|---|---|---|---|---|
| Takedowns | `claude/pwfix-takedowns-mnln5t` | `d35d7c247` | 0 | 1 | 3 |
| Pause | `claude/pwfix-pause-l985ok` | `ba5b72f8c` | 0 | 1 | 4 |
| Console facts | `claude/pwfix-consolefacts-9ltfgz` | `3806a453b` | 0 | 0 | 3 |
| The three together | local merge only | not pushed | 1 | 0 | 0 |

**Not clean.** One small rename must be made before all three can land. Each fix does what its brief asked. Console facts can land as it is.

`origin/main` moved during this check, from `43482c62a` to `232fbb6a3`. The live page checks ran on the older merge. The main
tests, type checks, web build and browser takedown flows were run again on the newer one.

This repository is public, so faults are described by what a person sees, with no steps.

## The four questions

| Question | Answer |
|---|---|
| Does the pause stop every path an agent can act by, and does Ask say so? | **For every path in use, yes, except that a city pause misses WhatsApp plans** (P-N2). Ask said "Tilly is off for now. You can still search our places and events." in a real browser, and no agent run was started. What happens to a booking caught by the pause is wrong (P-M1). |
| Is a privacy fault left on takedown pages? | **None found on the listing's own pages, share cards or the API. One is left on lists** (T-M1). |
| Can one press remove something for good? | **No.** Nothing is chosen at the start. Remove needs a choice, a reason and a yes. The API and the database refuse it without a reason. |
| Are the console's numbers true? | **The total is.** Cost showed $17.00 where the made-up rows add up to $17.00. The table under it can show one day more (C-N1). |

## The three together

### J-B1. Blocker: two database steps have the same number
- The pause step and the takedowns step are both `20261224080000`. Each works alone. With both in, the local database stops at start with a duplicate key.
- **Fix:** give one a new number. I used `20261224080100` for takedowns, on my copy only. All 154 steps then built from zero.

### Merge notes (not counted)
- Takedowns now conflicts with main in three files: `apps/admin/scripts/db-apply.sh`, `apps/admin/test/db/harness.ts` and `apps/web/app/(consumer)/cards/event/[eventId]/route.tsx`. Pause and console facts merge with main cleanly. The three branches also conflict with each other in `STATUS.md`; keep every entry.
- **Take care with the event share card.** Main's side keeps answers for up to an hour, which would undo the privacy fix. Keep main's "called off" words, and the takedown branch's fresh reads with no `revalidate` line. `apps/web/test/listing-reads.test.ts` fails if main's side is kept (tried).
- In the other two files keep both sides, with takedowns last.

## Takedowns

### T-M1. Major: lists can still name a hidden listing, for longer than the console says
- The console says lists on the web "follow within a few minutes". Home and Explore keep their answer for 5 minutes, but the first visitor after that still gets the old one.
- **Seen:** 400 seconds after a hide, the first visit to Home and to Explore still named the hidden place or event. The next visit did not. On a quiet page that first visit can come much later, so our 24-hour promise is not certain. The links lead to "not found".
- **From the code, not measured:** the sitemap works the same way with 6 hours, and its addresses hold the listing's name.
- This is older than the branch, which fixed the listing pages and cards. It is counted because the brief asks that no privacy fault remains.
- **Fix:** clear the kept lists and the sitemap when a listing is hidden or removed, or read them fresh. Until then, correct the sentence in the console.
- **Where:** `apps/web/app/(consumer)/page.tsx`, `explore`, `events`, `sitemap.ts`; `apps/admin/app/(console)/takedowns/[id]/page.tsx:105`.

### Minors
- **T-N1.** An unpublished listing hidden by a request from before this step is still published if that request is rejected (seen). New requests are right. Check old open requests when the step goes in.
- **T-N2.** If staff untick every listing on a hidden request, it still says "hidden" though it hides nothing (seen).
- **T-N3.** On the place and event pages, "Change listing" can set "Removed" with a choice and a reason but no question. The takedown form now asks one. Older than the branch (from the code).

### Checked and right
- After a hide, the place, event and claim pages gave "not found" at once. Share cards showed the plain site card.
- No API answer I tried named the hidden listings, and nor did search.
- Swap: the wrong listing came back, the right one was hidden, and the request stayed open. A swap on a request made before the step works.
- Requests about waitlist details are hidden from a curator and shown to ops.
- People who are not staff cannot call the new database functions.

## Pause

### P-M1. Major: a booking caught by the pause ends as failed, and the organiser is told something untrue
- A request approved at night waits for 9 in the morning. If booking is paused at that moment, no message leaves, which is right. But the booking then ends as failed.
- The organiser reads "We couldn't reach the venue. Call them yourself, or pick another place." Nobody tried the venue. I found no notification, and nothing starts again after the lift (seen in a test on the real worker).
- The hand-over does not name it. The wait for a venue's reply already holds until the lift; this one does not.
- **Fix:** hold the queued send until the lift, or end it with words that say Tilly is off.
- **Where:** `apps/api/src/modules/bookings/agent/jobs.ts`, `services/agents/src/booking/state-machine.ts` (`queued_send`), `services/agents/src/booking/status.ts:149`.

### Minors (all from the code)
- **P-N1.** While paused, "lock", "walk in" or "book" sent from the app to a WhatsApp plan is answered as queued, then dropped without a word.
- **P-N2.** A city pause does not stop Tilly in WhatsApp plans: `apps/api/src/modules/whatsapp/runtime.ts:106` asks without a city. The hand-over does not claim it does.
- **P-N3.** The WhatsApp commands that message venues have no pause check. Nothing starts them today. Add the check before real venues are switched on.
- **P-N4.** `category_batch.py` asks a model without reading the pause. A person runs it by hand and it writes to no database.

### Checked and right
- In a browser, Ask stopped for each of three pauses: everything, the finder, and Nairobi. It answered again after the lift. The reason staff typed was not shown.
- Bookings, picks, drafts, voice, a guest's Ask, reading and WhatsApp plans have tests that pass. Pauses set before the step count.

## Console facts

### Minors
- **C-N1.** The table under the 14-day total can show a 15th day. I saw 10 December listed with $7.00 while the total, rightly, left it out. The two do not add up for a reader. The breaker history reads the same days (from the code). `apps/admin/src/server/data.ts`, `costOverview`.
- **C-N2.** The page says the table lists "agent and finder runs only". It also lists discovery source runs (from the code).
- **C-N3.** The model cost of the booking reader is not in the budget, and the page does not name it among what is left out. The reader is off by default (from the code).

### Checked and right
- The total counts today and the 13 days before, WhatsApp included. A row of 14 and a row of 15 days ago were left out.
- The page says no message is sent at 70%. The takedown clock says "tell the founder". Neither claims an alert that did not go out.

## Tests

On main at `232fbb6a3` with the three branches, and the takedowns step renumbered:

```
Console, database                                     Test Files  11 passed (11)   Tests  260 passed (260)
Console, unit                                         Test Files  21 passed (21)   Tests  209 passed (209)
API: pause, guest Ask, picks, routes, admin, takedown Test Files  9 passed (9)     Tests  170 passed (170)
API ask module                                        Test Files  17 passed (17)   Tests  141 passed (141)
API whatsapp                                          Test Files  11 passed (11)   Tests  90 passed (90)
services/agents: finder, booking, guardrails          Test Files  5 passed (5)     Tests  1265 passed (1265)
services/whatsapp people                              Test Files  7 passed (7)     Tests  237 passed (237)
Web: listing reads, places, events, Ask, search       Test Files  9 passed (9)     Tests  146 passed (146)
Database (pgTAP), 8 files                             2470 ok, 0 not ok
Browser, takedown flows 5 and 5b                      2 passed (15.0s)
Type checks: admin, web, api, agents, whatsapp        all clean
Web build                                             passes
```

On the older main (`43482c62a`) with the three branches only:

```
Discovery (Python, on Postgres)   288 passed
API whatsapp, offline             Tests  28 passed | 9 skipped (37)
Database (pgTAP), 26 files        0 not ok
Takedown drill                    1 failed, 161 passed
```

**Database steps:** both ran twice with no error, on a new database and on one already filled by the old functions.

**Failures that are not from these branches:**
- The takedown drill fails the same one test on main alone. Its list of tables needs `private.source_switched_off_places`.
- Browser flow "6. curator sees only their screens" expects an old menu. It does not know Trending, Editorial and Categories. The six tests after it did not run.
- `guest-pitch-ask.test.ts` failed 2 of 23 on a reused database. A made-up place ID held the digits the test forbids. It passes on a new one.

**Not run:** lint, the full suite, the mobile app.

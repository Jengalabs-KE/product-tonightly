# stack1-merge: pxrules and pf20m on top of pt4

Status: finished. One test fails, and it fails on `main` alone too (below).
Ran as: model opus, effort medium (as the brief set).
Branch: `stack1-merge-bc2fes` (the one this session was given).

## The shas

| What | Sha |
|---|---|
| The stack, tested (this hand-over is the only commit after it) | `73e9e7317e3d1276b6167be91c13a9d952bf96de` |
| `origin/main`, merged in | `d08d1609e0298b3e3543b38c27e729cd0da6e651` |
| Start: pt4-merge, branch `pt4-merge-conflict-c1dn8n`, "Status: finished" | `670520255` |
| `origin/oracle/pxrules-land` (`c580ab764`), merge commit | `f9a25a2d6` |
| `origin/oracle/pf20m-land` (`f2173e288`), merge commit | `eeadead1b` |

`main` was already inside pt4-merge at the start. It moved during the work, so it was merged last, not first. `origin/oracle/stack1-land` was not used.

## What was settled, clash by clash

| File | Settled |
|---|---|
| `plans/loop.ts`, `plans/routes.ts` | Both. The stack names every reason a place is out (closed, too small). pxrules counts guests, uses trip times, and keeps a decided result as stored. Size is said before a person's own missing 18+ answer, as in pxrules. |
| Phone Today `model.ts` | The stack's row count for the loading shape stays. pf20m's line has the reason only: no match percentage, on purpose. |
| Phone Ask `OptionCard.tsx` | pf20m's source and date on every card, and pt4's "The link is hidden in this test." |
| Web `activities/[activityId]/page.tsx` | pf20m's "Listed in our sources", and pt4's made-up label and note. |
| Agents `finder/router.ts`, `types.ts` | Both: places not open yet are never suggested; "expected" events are known. |
| Two test snapshots | Made again from the merged code, then read line by line. All differences are pf20m's words, plus the "Book" button in the phone's "Ask (answer)". That button was already on the stack and missing from the picture, so that old failure is gone. |
| `STATUS.md`, `docs/OPEN-ITEMS.md` | All entries kept. |

The files both pt4 and pf20m changed without a clash (`ask/stream.ts`, `night/_night/card.ts`, `contracts/src/places.ts` and the rest) were read side by side. Both changes are in each.

## Did any behaviour change beyond keeping both

Two small things, both from the sides meeting:

1. **`apps/api/src/lib/venue-guard.ts`, a code change of mine.** pf20m lists our own page first and the venue's site second, as "Their website". In the friends' test, pt4 swaps a real venue's link for our own page. Together, "Their website" would have opened our page. Now that second source is left out when our page is already on the list. Only with the tester setting on.
2. **Words when a place can't be picked.** A place both closed and too small now says both: "That place is closed at the plan's time and can't take a group of 2, so it can't be picked." If it is too small and also breaks someone's need, it adds "doesn't fit everyone's needs". It never says whose. pxrules alone said only the size there. The place's card already showed both.

Tests added: one for each (`venue-guard.test.ts`, `plans-closed-place.test.ts`).

## Tests run

On `eeadead1b`, before main's last three commits. Those change only web files and documents, so only the web checks were run again after them. Local database, all 148 migrations, a separate database for each part.

```
API, part 1     Test Files  1 failed | 50 passed (51)   Tests  1 failed | 688 passed | 4 expected fail (693)
API, part 2     Test Files  52 passed (52)              Tests  671 passed | 3 expected fail (674)
API, part 3     Test Files  51 passed (51)              Tests  712 passed | 2 expected fail (714)
Modules, each with its own settings:
  takes         Test Files  11 passed (11)              Tests  144 passed (144)
  ask           Test Files  16 passed (16)              Tests  126 passed (126)
  seen          Test Files  2 passed (2)                Tests  20 passed (20)
  whatsapp      Test Files  10 passed (10)              Tests  82 passed (82)
  whatsapp offline, with the real SQL
                Test Files  4 passed (4)                Tests  29 passed (29)
  advisory      Test Files  3 passed (3)                Tests  39 passed (39)
  consents      Test Files  1 passed (1)                Tests  31 passed (31)
  freshness     Test Files  2 passed (2)                Tests  20 passed (20)
  editorial     Test Files  1 passed (1)                Tests  6 passed (6)
contracts       Test Files  26 passed (26)              Tests  361 passed (361)
huddle-engine   Test Files  20 passed (20)              Tests  275 passed (275)
agents          Test Files  54 passed (54)              Tests  2681 passed (2681)
notify          Test Files  15 passed (15)              Tests  278 passed (278)
notify (db)     Test Files  8 passed (8)                Tests  118 passed (118)
whatsapp svc    Test Files  29 passed (29)              Tests  870 passed (870)
admin           Test Files  18 passed (18)              Tests  163 passed (163)
admin (db)      Test Files  9 passed (9)                Tests  240 passed (240)
site            # tests 30  # pass 30  # fail 0
phone           Test Files  143 passed (143)            Tests  2171 passed | 2 skipped (2173)
```

On `73e9e7317`, with main in:

```
web             Test Files  170 passed (170)            Tests  2594 passed (2594)
First screens: 63 measured, 0 over 300.0 KB; biggest /plans/<id> at 297.6 KB.
```

Type checks and lint: clean in all ten changed packages (web again after main).

## Not green

`apps/api/test/contract/plans-late-close.test.ts`, "a vote that lands before the worker's lock look does not put it off": "This Plan is decided or closed". The same test was run on `main` alone at `d08d1609e` and fails the same way. That was at about 01:00 Nairobi time, so the evening reason in `docs/OPEN-ITEMS.md` may not explain it. Not looked into.

`/me` was 300.1 KB on the stack. Main's new commit fixes it.

## Done when (the task's lines)

- Start from the finished pt4-merge, named with its commit: yes.
- Merge main if it moved: yes, last.
- pxrules-land and pf20m-land, one commit each: yes.
- Both sides' behaviour kept, no match percentage on Today: yes, with the two notes above.
- All tests of each package touched, all API modules, type checks, web first-screen check: run; one failure, on main too.
- This hand-over with both shas: yes.

The brief's general rule says not to run the full suite, but its task names these packages one by one. The task's list was followed.

## Known limits

- From the pf20m check, still open: the phone's loading shape for a small Tilly card is one line shorter than the card.
- pf20m's five questions for Nilay are in `.handover/pf20m.md`.
- Not run: browser end-to-end specs, the journey, the database SQL tests, the phone's own API tests (`test:api`), the staging script, a real phone.
- `services/whatsapp` was not built. pt4-merge says its build fails, from before this work.

## What is left

- Landing, by the orchestrator.
- The one failing test on main.

## Founder said

Nothing.

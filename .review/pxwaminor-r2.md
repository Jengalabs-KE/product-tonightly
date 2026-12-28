# pxwaminor: small WhatsApp join fixes, check round 2 (the last)

Reviewed commit: `c298d8972`, against `a91b315b7`. It sits straight on today's `origin/main` (`27ffd33b4`, looked up again at the end), so the join with `main` is that same commit. No clash.
Blockers: 0
Majors: 0
Minors: 2 (1 partly from this repair, 1 old)
Tests: pass
Verdict: may it land: **yes**

The checker did not write the code. Made-up data only, on a local throw-away database built from all 166 migrations. WhatsApp stayed off.

## 1. The eight findings of round 1

| # | State | Case tried | New test red without its repair |
| --- | --- | --- | --- |
| 1, invited or in line told "already in" | closed | Invited, by JOIN and by "I'm in", on a decided plan: saved as in, and reads place and time. With no seat free: number in line, no place, no time, not counted. | yes, 4 tests |
| 2, the look at the plan fails | closed | Look fails for any reason: they read at once that they are in, and how to stop. An open plan is not looked at. | yes, 1 for each of the two parts |
| 3, ordinary words read as a code | closed for the nine words named | Each of the nine after "join". Other six-letter names and towns can still be read as a code, as round 1 accepted. | yes, 9 |
| 4, back after "can't make it" | closed | Open and decided plan: "Welcome back", and the booking agent gets `back_in` once. With no seat free: number in line, and no `back_in`. | yes: words 2, event 2, the engine's flag 1 |
| 5, time over but still marked decided | half | The words are right: "has ended". The person is still saved as coming. See finding 1. | yes, 1 (it checks the words only) |
| 6, made-up time | closed | JOIN and the invite on an open plan with no time say "no time set yet". | yes, 1 |
| 7, four rules with no test | closed | Each rule taken out on its own. | yes: hidden 1, called off 2, no time 1, ended 3 |
| 8, "has ended" on a plan that goes on | closed | New on an older decided plan, link off, taken off: "isn't taking new people". Called off, happened, run out: "has ended". | yes, 1 |

## 2. Who is counted in, and who reads a place or a time

28 cases, each by JOIN and by "I'm in". Both ways gave the same answer. "Decided" below covers the group-loop kind and the older kind where both apply.

| Who | Counted in | Place or time told |
| --- | --- | --- |
| New, older decided plan | no | no |
| New, link off, open or decided | no | no |
| New, taken off by the organiser, both kinds | no | no |
| New, blocked | no | no |
| Waiting to be let in, both kinds | no | no |
| New, invited or back after "can't", no seat free | no, in line | no |
| New, plan at its most members | no | no |
| Invited, called off, happened or run out | no | no |
| New, group-loop decided plan | yes | yes, they are in |
| Invited, decided plan, also with the link off or the plan at its most members | yes: they are on the plan already | yes, they are in |
| Invited, "I decide" plan whose time is over | no | no |
| Invited, back or new, decided plan whose time is over | **yes** (finding 1) | no |
| In line, seat offered, sends JOIN | yes, takes the offered seat | yes, they are in |

Somebody invited earlier who was blocked later is still on the plan, so JOIN counts them in and tells them the place. The app does the same: it shows them the plan and takes their "I'm in" (tried). This work does not widen what they can read. Not a finding here.

**Two JOINs at the same moment for the last seat.** 90 rounds: 15 each of invited with invited, invited with new, new with new, back with invited, back with new, back with back. Every round: one got the seat, the other read number 1 in line, and the plan never went over.

**Who can read a place or a time.** Nobody who is not counted in. Before the repair, somebody invited or in line could read it. That is closed.

## Findings

Lines are those of `c298d8972`.

1. [minor, partly new] `services/whatsapp/src/flows/user.ts:176-178`. On a decided plan whose time is over, JOIN or "I'm in" reads "has ended", but the answer was already saved: the person is counted as in, and the booking agent is told `joined` or `back_in`. For somebody invited this is new with this repair; for somebody back after "can't", or new on a group-loop plan, it is older. With no seat free they read a number in line for a plan that is over. The app also takes "I'm in" at that point (tried), so it is no wider than the app. It lasts until the plan is closed, up to two days.
   Smallest fix: work out `decided` before the join, and when the plan is `locked` and not `decided`, say `copy.planClosed` and return. Tried in a copy: nobody was counted, no event went out, and all five cases read "has ended". The service tests (910) and the four API files nearest to it (37) stayed green.
2. [minor, old] `services/whatsapp/src/flows/user.ts:191`. A new person who only gets a place in line is told to the booking agent as `joined`. Nothing on `main` was found that acts on that word today.
   Smallest fix: send `joined` only when there is no `waitingPosition`. Not tried.

## 3. Tests

On the join with today's `main`:

```
services/whatsapp, all                        Test Files  30 passed (30)   Tests  910 passed (910)
apps/api WhatsApp, database, part 1 of 4      Test Files  3 passed (3)     Tests  38 passed (38)
apps/api WhatsApp, database, part 2 of 4      Test Files  3 passed (3)     Tests  22 passed (22)
apps/api WhatsApp, database, part 3 of 4      Test Files  3 passed (3)     Tests  31 passed (31)
apps/api WhatsApp, database, part 4 of 4      Test Files  3 passed (3)     Tests  30 passed (30)
apps/api WhatsApp, test-offline, with SQL     Test Files  6 passed (6)     Tests  53 passed (53)
apps/api joining and seats, part 1 of 4       Test Files  5 passed (5)     Tests  77 passed (77)
apps/api joining and seats, part 2 of 4       Test Files  4 passed (4)     Tests  78 passed (78)
apps/api joining and seats, part 3 of 4       Test Files  5 passed (5)     Tests  130 passed (130)
apps/api joining and seats, part 4 of 4       Test Files  5 passed (5)     Tests  120 passed (120)
services/agents, both cost-map files          Test Files  2 passed (2)     Tests  61 passed (61)
```

The WhatsApp database parts make 12 files and 121 tests, the same as in the hand-over. Each part had its own copy of the database.

Joining and seats, by part:
1. plans-seats-hidden-votes, plan-rules, plans-group-size, plans-coming, plans-guests
2. plans-fork, plans, plans-lifecycle, plans-lock-line
3. plans-i-decide, plans-alone, plans-cancel, plans-late-close, plans-handover
4. guest-place, called-off, guest-rules, crews-link, plans-age-declared

Type checks: `services/whatsapp`, `apps/api` and `services/agents` clean. Lint of `services/whatsapp` and the API's WhatsApp folder: clean.

Not checked: the full repository suite; the other API contract tests; a real WhatsApp message; the 1:1 plan flow, which is switched off (its own tests passed); plans outside Nairobi's time zone; a try that stops after the answer was saved but before the reply (older, named in the hand-over); the test of finding 1's fix against every suite.

## Rows for docs/OPEN-ITEMS.md

| Source | File | Finding | Severity |
| --- | --- | --- | --- |
| pxwaminor round 2, #1 | services/whatsapp/src/flows/user.ts:176 | JOIN on a decided plan whose time is over says it has ended, but still counts the person as in and tells the booking agent (or gives a number in line). The app takes the answer too. Fix: say it has ended before the join is saved (tried). | minor |
| pxwaminor round 2, #2 | services/whatsapp/src/flows/user.ts:191 | A new person who only gets a place in line is told to the booking agent as `joined`. Older than that work; nothing found that acts on it yet. Fix: send it only when they have a seat. | minor |

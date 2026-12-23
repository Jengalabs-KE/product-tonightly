Round: 3 (check of fix 2, merged with the next stack)
Findings: 7
Blockers: 0
Majors: 1 (in the stack, not in the age change)
Minors: 6
Tests: fail (one web test, and it fails the same on the stack without the age change; two SQL checks fail that the last check also saw on plain main; everything else passes)
Verdict: the age change is ready to land. The stack needs one small fix on the night page first, or the full test run will be red.

# pxanyage: last check, age and privacy

Checked: `origin/claude/pxanyage-fix2-6cel6w` at `50ffde0ea`, merged on this machine with `origin/oracle/stack-1224d` at `7debf0ce3`. Not pushed. Main was at `43482c62a`. None of the three had moved when the tests ended.

"Shown" means I made it happen with made-up people and places on this machine. "Read" means code only. "Tested" means the repository's own tests, which I ran on the merge.

## The three questions

| Question | Answer | How I know |
|---|---|---|
| Does any place still show 18+ things to a person who said under 18? | **No list, page, search, alert or idea does.** Three small leftovers are in minors 2, 3 and 4. | Tested on the API, web and phone. Read: the whole fix and the whole stack. Shown: a thing to do at a hidden 18+ place is not opened either. |
| Does anything new ask an age? | **No** | Read: web, phone, site, WhatsApp, admin and the stack's new screens. There is only the "I'm under 18" switch, the label "18+, bring ID", and the WhatsApp line that Plansy is for 13 and over. |
| Does a missing answer block anything? | **No** | Shown: a new account has no answer and no age limit on its searches. Tested on lists, plans, alerts, saves and bookings. |
| Does anything else break? | **Not from the age change.** The stack broke one thing: major 1. | All tests below. |

## The two majors from the last check

| Major | Closed? | How I know |
|---|---|---|
| 1. The "a table freed up" message | **Yes** | Tested and read: the answer is checked when the message is sent, a new alert is refused, the list hides the name, and Activity leaves it out. |
| 2. The phone kept 18+ places on screen after the switch | **Yes** | Tested and read: the answer is part of the key of every list, so each one loads again. Two leftovers are in minor 2. |

Minors 1, 2 and 3 of the last check are fixed too (read and tested).

## Privacy of the answer

- Shown: the app roles in the database cannot read the answer, and signed-in people cannot run the function that gives it.
- Shown: someone else's view of a profile does not hold it. The person's own data export does.
- Read: it goes when the account is deleted. When a friend is the reason, the plan only says the place "doesn't fit everyone's needs".
- Shown: an older app's "no" turns the switch on. An older app's "yes" does not turn it off. Only the person's own switch does.

## Blockers

None.

## Majors

1. **In the stack, not the age change: the night page tells testers to call a real venue.** Shown. In the friends' test, a real venue must say it can't be booked. The stack's new booking words on the night page no longer read that note. The page says "No table is booked. To book one, message or call the venue yourself." The venue's number stays hidden. Main shows the note.
   - Where: `apps/web/app/(consumer)/night/_night/NightView.tsx`, `bookingWords` (line 43). The commit is "nightfacts: into stack d".
   - It also makes a test fail: `night/_tests/night.test.tsx`, "a real venue in the friends' test says it can't be booked". It fails on the stack alone and on the merge. On main the file passes (49).
   - Fix: end `bookingWords` with `return card.venue?.bookingNote ?? "No table is booked. …"`. The test also needs a plan with no table (`card({ status: "locked" })`), because its made-up plan now counts as booked. I tried both changes together in a throwaway copy: 53 passed. I changed nothing in the stack.

## Minors

1. **One function still uses the old order of consent answers.** Read. The stack now takes the last saved consent answer by its number (`seq`). `private.said_under_18` still goes by time (`20261224030000_pxanyage_01_said_under_18.sql`, line 24). It matters only for a date of birth, which no screen asks for, and only if the database clock steps back. Change it to `order by c.seq desc` when the file is renumbered (see "For landing").
2. **Phone: search results already open on "Pitch a spot" may stay after the switch is turned on.** Read. `apps/mobile/src/features/plan/screens/Pitch.tsx` keeps its own results, and "Save a link" may do the same. Tapping one is refused with the reason.
3. **Older plan flow: a coin-flip tie can still be swapped to an 18+ place** after someone in the plan says they are under 18. Read: `apps/api/src/modules/votes/routes.ts`, `pickOtherWinner`. The builder names this limit. Booking that place through Plansy is still refused.
4. **An answer given on the phone reaches an open browser up to 15 minutes later.** Minor 5 of the last check, not changed.
5. **A date of birth alone does not reach the web pages.** Minor 4 of the last check, not changed. Also shown: the ranking still uses a stored date of birth after its consent is taken back. Main's ranking also reads it without looking at the consent (read). It can only leave places out.
6. **The first screen of a plan page is close to its limit:** 297.3 KB of 300 KB. It passes.

## For landing

- **Database step number.** `20261224030000_pxanyage_01_said_under_18.sql` comes before steps already on main (`20261224060000`) and in the stack (up to `20261224060300`). Give it a number after those. All 153 steps apply in today's order. I did not try the new order. The stack's steps do not touch the ranking functions it changes.
- **Five files conflict.** Keep both sides in each:
  - `apps/api/src/modules/guests/routes.ts`, `apps/api/src/modules/pitches/routes.ts` and `packages/contracts/src/plans.ts`: both `ageLimit` and `placeStatus`.
  - `apps/api/src/modules/plans/routes.ts`: the stack's imports, with `OWN_AGE_MISSING` now `OWN_UNDER_18`.
  - `apps/web/app/(consumer)/cards/event/[eventId]/route.tsx`: the stack's called-off card, **with `{ forViewer: false }` on both `serverApi` calls**. Without it a shared picture could change with who opened it first.

## Tests

All on the merge, on this machine.

```
API contract and neighbours (part a)  Tests  466 passed (466)
API contract and neighbours (part b)  Tests  477 passed (477)
API contract and neighbours (part c)  Tests  398 passed (398)
API contract, the other 14 files      Tests  66 passed (66) | 96 passed (96) | 63 passed (63)
API modules:
  ask         Tests  125 passed (125)
  takes       Tests  143 passed (143)
  whatsapp    Tests  88 passed (88)
  advisory    Tests  39 passed (39)
  consents    Tests  31 passed (31)
  freshness   Tests  20 passed (20)
  seen        Tests  20 passed (20)
  editorial   Tests  6 passed (6)
notify              Tests  278 passed (278)
notify, database    Tests  122 passed (122)
ranking             Tests  353 passed (353)
ranking, database   Tests  138 passed (138)
plan engine         Tests  273 passed (273)
contracts           Tests  368 passed (368)
fixtures            Tests  37 passed (37)
agents              Tests  2687 passed (2687)
whatsapp service    Tests  870 passed (870)
web                 Tests  1 failed | 2597 passed (2598)
phone               Tests  2183 passed | 2 skipped (2185)
store listing       Tests  73 passed (73)
admin, place history  Tests  3 passed (3)
site, app privacy   tests 11, pass 11, fail 0
SQL, shared         total 5807 checks, 0 failed, 0 files with problems
SQL, notify         total 27 checks, 0 failed, 0 files with problems
SQL, ranking        total 299 checks, 2 failed, 1 files with problems
First screens: 62 measured, 0 over 300.0 KB; biggest /plans/... at 297.3 KB.
```

- The web failure is major 1.
- The two ranking SQL failures are checks 3 and 14 of `b25_001_rights_test.sql`. The last check saw both on plain main. I did not run them on main again.
- The ranking database tests first failed on 8 files: a database rule drops the made-up menus they load. The last check found the same on main. I turned that rule off in my throwaway database and all 138 passed.
- The ranking SQL checks showed more failures on a database that other tests had used. On a clean one only the two above fail.
- Type checks pass for API, contracts, plan engine, fixtures, ranking, notify, agents, WhatsApp, phone (both parts) and web. Lint passes on all 258 changed code files.

## Not checked

- A real phone or a real browser. The phone and web were tested in the test tools only.
- The admin database test `pwfix-history.test.ts`, which comes with the stack. It expects its own database setup.
- The browser end-to-end tests, and the messages as WhatsApp itself would deliver them.

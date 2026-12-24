# stack-h: four checked pieces put together

Base: `origin/main` at `1c6f4ed8b`. One squashed commit for each piece, then one for this note, the status and the open items.

## What is in

| # | Commit | Piece |
| --- | --- | --- |
| 1 | `b3d852fad` | pf24load-fix1: a command that loads and takes away 12 made-up venues for the friends' test, and their label |
| 2 | `fb3aa690c` | pwfix-staffadd-chk: the founder adds staff by work email; ops sees staff first names |
| 3 | `ae6dfbc8a` | pxbookterms-fix1: booking requests wait for the final venue terms |
| 4 | `10591e7b4` | pxagent2-chk: a venue the booking agent asked is always told, once |

Nothing was left out. Every branch already held main at `1c6f4ed8b`, so each commit is the branch's own changes only. Product code and tests are the same, line for line, as on the four checked branches.

## Clashes

**No clash in the code, and none that had to be settled by hand.** Places where two sides meet:

| Where | What meets | Kept |
| --- | --- | --- |
| `STATUS.md` (1, 2) | Each piece added an entry; Git joined them | Every entry. |
| Open booking requests at made-up venues (1, 4) | Piece 1's take-away withdraws a request; piece 4 changes when a venue is told. Different files, the same code path | Both. Read through: the take-away uses the agent's own "withdraw", and the note is written at most once. The tests of both ran together and pass. No test was added for the two at once. |
| Database step number (2) | `20261224080000` was free on main, but the pause step had that number before stack-g, and a README still named it | Renumbered, see below. |

`STATUS.md` and `docs/OPEN-ITEMS.md` were compared line by line with main and all four branches. No line is missing.

In the notes the pieces brought, model names and the vendor part of branch names were taken out.

## Database steps

| Was | Now |
| --- | --- |
| `20261224080000_pwfix_staffadd_01_add_by_email` | `20261224070500` |

- It is the only new step. The other three pieces have none. Its notes were changed to match; the SQL is unchanged.
- On a database of main filled by some of the tests (128 made-up people, 30 plans, 153 places, 11 staff roles, 27 log rows) it ran three times. People, sign-ins, staff roles, the log, plans, places and bookings did not change.
- The structure is the same after runs 1, 2 and 3, and the same as a database built from nothing (161 steps).
- `services/discovery/README.md` named the pause step by its old number. It now says `20261224070300`. This was left over from stack-g.

**Order of release:** database, then API, worker, WhatsApp, notices and console, then web and phone.

## Added to docs/OPEN-ITEMS.md, dated 24 December

Minors 1 and 2 of `.review/pxagent2-chk.md`, one row each. Both say they must be fixed before any real venue.

## Counts

By the rule of 22 December the changed parts and those beside them were run, plus all database tests and all WhatsApp tests. Each API group had its own database.

| What | Result |
| --- | --- |
| Database tests (pgTAP), all 75 files | 5846 ok, 0 not ok |
| WhatsApp service | 882 passed (30 files) |
| API module whatsapp | 108 passed (12 files) |
| API module whatsapp offline, with the real SQL | 39 passed (5 files) |
| API: made-up venues, booking agent, pause, hand-offs | 142 passed (5 files) |
| API: own bookings, venue guard, trust, bills, new organiser, consent clean-up | 238 passed (18 files) |
| API: plans, parties, demo plans and reset | 616 passed (35 files) |
| API: admin, sign-in, no-leak, weekly, worker, route table | 379 passed (19 files) |
| API: listings, venue page, photos, claims, takedowns, under 18, people | 181 passed (12 files) |
| Booking agent | 1284 passed (4 files) |
| Notices | 290 passed (17 files); on a database 125 passed (9 files) |
| Console | 228 passed (24 files); on a database 270 passed (12 files) |
| Contracts | 378 passed (30 files) |
| Web: venue pages, home, Explore, trending, cards, legal links | 412 passed (37 files) |
| Web first-screen check | 67 pages measured, 0 over 300.0 KB. The plan page is the biggest: 298.4 KB |
| Phone: Explore, Today, Tilly's picks, shared screens | 439 passed (35 files) |
| Type checks | api, web, phone, console, contracts, agents, notify, whatsapp: no errors |
| Lint of every changed code file | no errors |
| API build | Passes, and makes `made-up-venues.js` |

No test failed in any run.

## Failures that main has too

| What | Here | Main |
| --- | --- | --- |
| `services/whatsapp` build | Fails on a folder setting, 2 errors | The same 2, already in `.handover/stack-g.md`. No file the errors name was changed here. Main's build was not run again |

No other failure was seen.

## Not run

- The rest of the API, web and phone tests, the ranking checks, payments and the warehouse.
- Browser tests, also piece 2's own `3-staff-add` (it passed in its check), and a real phone.
- The made-up venue command itself. Its tests ran on a throw-away database; nothing was loaded anywhere.
- Anything on staging, and the full CI run.

## To know at landing

- **Friends' test:** after the deploy a person runs the load command (`docs/ops/MADE-UP-VENUES.md`). On the web, testers can't see a venue's scripted answer. The phone shows it only in a build with `EXPO_PUBLIC_TILLY_BOOKING=1`.
- **New staff in production:** the founder must still set up the person's second factor outside the console. The Staff page does not say so (minor 2 of its check).
- **Venue terms:** the final text needs a new version number, not VT-1. N1 and N2 of `.review/pxbookterms-chk.md` come before `VENUE_TERMS.final` is turned on.
- **Booking agent:** API and worker go out together. It sends only to the stand-in. Two choices for Nilay are in `.handover/pxagent2.md`.
- No setting, switch or default changed. Parties stay off.
- The plan page has 1.6 KB left before its limit.

## Verdict

**Ready for the merge session.** All four pieces are in, and no failure from this stack is left. Database first, then API, worker, WhatsApp, notices and console, then web and phone.

Round: 2 (check of fix 1)
Findings: 8
Blockers: 0
Majors: 2
Minors: 6
Tests: pass for this change (one API test, one phone test and two SQL checks fail, all four the same on plain main)
Verdict: one small fix, then land. The four majors from the last check are closed. Nobody is asked an age and a missing answer blocks nothing. But "never shown or offered 18+ places anywhere" is not fully true yet: two places are left.

# pxanyage: did fix 1 close the four majors?

Checked: `origin/claude/pxanyage-fix1-zxiatz` at `0a134af7b4481a0ebb63decdf3b439e40063bee2`, merged on this machine with `origin/main` at **`dfcf13d558949c4a5bbc53c42624fea6856f4dc2`**. The branch already holds that main, so the merge changed nothing. It was not pushed. Main had not moved when the tests ended.

"Shown" means I made it happen with made-up people and places on this machine. "Read" means code only. "Tested" means the branch's own tests, which I ran.

## The four majors

| Major from the last check | Closed? | How I know |
|---|---|---|
| 1. Browsing on the web | **Yes** | Shown on the built site with a stand-in API. For a browser whose person said it, Home, Explore, Search, Map, Events, a collection, a place, an event and a thing to do all ask for the list without 18+ places. For anyone else they do not. The two answers are kept apart. |
| 2. Trending and the plain lists | **Yes** | Tested and read: trending, the trending rows in Today, event lists, place search by name, things to do, editors' picks, collections, saves and Seen. |
| 3. A group plan forgets the venue's limit | **Yes** | Tested and read: the plan uses the stricter of the event's (or thing's) limit and the venue's (`apps/api/src/modules/plans/engine.ts`). |
| 4. "I decide", "It's on" and booking | **Yes** | Shown for a plan at one fixed place: refused with "That place is 18+, and you told us you're under 18, so it can't be picked." Tested and read for "I decide", "We decided in the chat", "It's on", own booking, desk booking and Tilly's booking list. |

## The other points

| Point | Met? | How I know |
|---|---|---|
| Nobody is asked an age | **Yes** | Read and tested: no age card, no age words in the sign-up tick, no party tick, on web and phone. No screen asks for a date of birth. The WhatsApp first message only says Plansy is for 13 and over. |
| A missing answer blocks nothing | **Yes** | Shown: someone who said nothing locks a plan at an 18+ place, and gets the 18+ message in major 1. Tested on every list and in plans and booking. |
| Never shown or offered 18+ places anywhere | **Not fully** | Majors 1 and 2 below, and minor 1. |
| Nothing else broke | **Yes** | Every failing test also fails on plain main. |

## Majors

1. **The "a table freed up" message still offers an 18+ place.** Shown. A person asks to be told if a table frees up at an 18+ bar, then says they are under 18. When a booking there is cancelled they still get: "A booking for 2 at (the bar) was cancelled, Saturday at 7pm. Ask them if the table is free." The API also still lists the alert with the bar's name, and still lets such a person make a new one. The page they would make it from is closed to them, so in practice this is about alerts set before the switch. Tickets for 18+ events follow the same path (read). Main sends the same message.
   - Where: `services/notify/src/facts.ts:204-209` (what makes the message out of date) and `apps/api/src/modules/alerts/routes.ts` (`onAlerts`, `createFreedAlert`).
   - Fix: count the alert as gone when `private.said_under_18` is true for the person and the place, event or venue is 18+. Use `refuseAdultTarget` when an alert is made. In the list, use the words already there for a listing that is no longer shown.

2. **On the phone, turning the switch on does not clear the 18+ places already on screen.** Shown for Today and Explore: after the switch is turned on, neither asks for its list again (0 new requests; a pull down then made 3 and 9). The tabs stay open behind Settings, so the person goes back to the same 18+ places until they pull down or restart the app. The switch says "Turn this on and we leave out 18+ and 21+ places for you." Tapping one is refused. The web does redraw.
   - Where: `apps/mobile/src/features/settings/Account.tsx:65-68` saves the answer; `apps/mobile/src/features/explore/hub/useHub.ts` (`useWho`) is the key each list loads by, and it holds only the account.
   - Fix: make the answer part of that key, so every list that uses it loads again. Check that nothing saved on the phone is filed under the same key first.

## Minors

1. **Place search on a plan link (web) is not covered, though the hand-over says it is.** Shown at the API: without the "leave out 18+" note the 18+ bar is found, with it the bar is not. Read: the web's route for that search never adds the note (`apps/web/app/(guest)/guest-api/[code]/[action]/route.ts`, `GET spots`). It touches only a person who said it in this browser and then uses a plan link as a guest. Fix: pass the browser's answer on there too.
2. **Someone who said it can still suggest or save an 18+ place by its ID.** Shown. A suggestion stays on the plan with "doesn't fit everyone's needs" and cannot be picked. A save is accepted, then left out of their own list. No screen leads there. Refusing both would be plainer.
3. **A review page of an 18+ place still opens for them.** Shown: one review, a person's reviews and a place's reviews still answer. They carry the place's ID, not its name. The Seen feed leaves them out.
4. **A date of birth alone does not reach the web pages.** Read. The API's own rule counts it, but the answer the web reads (`saidUnder18` in `/me`) is only the switch. No screen asks for a date of birth, so nobody can be in this state today.
5. **An answer given on the phone reaches an open browser late.** Read: at the next sign-in renewal, up to 15 minutes. The builder also names a short gap on the first page after sign-in.
6. **`/me` is at 299.8 KB of 300.0 KB.** It passes, and it is no bigger than on main (299.9 KB). The next addition may not fit.

The builder's own stated limits still hold and I do not count them: a friend can put an 18+ place on a plan (labelled, cannot be picked), and someone who said it can join a plan already locked at one.

## Tests

On the merge:

```
API, all files, in 3 parts  Tests  635 passed | 1 expected fail (636)
                            Tests  1 failed | 645 passed | 9 expected fail (655)
                            Tests  694 passed (694)
API modules, own settings:
  advisory                  Tests  39 passed (39)
  consents                  Tests  31 passed (31)
  editorial                 Tests  6 passed (6)
  freshness                 Tests  20 passed (20)
  whatsapp, offline         Tests  20 passed | 9 skipped (29)
  whatsapp                  Tests  82 passed (82)
  ask                       Tests  124 passed (124)
  takes                     Tests  143 passed (143)
  seen                      Tests  20 passed (20)
contracts                   Tests  365 passed (365)
huddle engine               Tests  273 passed (273)
fixtures                    Tests  37 passed (37)
ranking                     Tests  353 passed (353)
ranking, database           Tests  137 passed (137)
notify                      Tests  278 passed (278)
notify, database            Tests  116 passed (116)
WhatsApp service            Tests  870 passed (870)
agents                      Tests  2384 passed (2384)
web, in 2 parts             Tests  1307 passed (1307)
                            Tests  1250 passed (1250)
phone, in 2 parts           Tests  1 failed | 962 passed (963)
                            Tests  1185 passed | 2 skipped (1187)
site                        tests 26, pass 26, fail 0
store listing               Tests  73 passed (73)
SQL, supabase/tests         total 5718 checks, 0 failed
SQL, ranking                total 299 checks, 2 failed
SQL, notify                 total 27 checks, 0 failed
```

Type checks pass: API, web, phone, site, contracts, ranking, huddle engine, fixtures, agents, WhatsApp, notify, admin. Lint passes on the changed files of every package.

Web first screens:

| | Measured | Over 300.0 KB | Biggest |
|---|---|---|---|
| This branch | 63 | 0 | `/me`, 299.8 KB |
| Plain main | 63 | 0 | `/me`, 299.9 KB |

No page is over its limit on plain main.

| Failure | On main too? |
|---|---|
| `plans-late-close.test.ts`, "a vote that lands before the worker's lock look does not put it off" | Yes, run on main |
| Phone snapshot "Ask (answer)" | Yes, run on main |
| SQL `b25_001_rights_test`, checks 3 and 14 | Yes, run on main |

## Limits of this check

- The web pages were asked for with a stand-in API, and the phone screens were run in the test tool. No real phone, and no person clicked through either.
- The ranking database tests need made-up menus that a trigger on main drops. I switched that trigger off in my throwaway database, as the last check did.
- `services/whatsapp` does not build here, on this branch or on main (a folder setting in its type config). Its tests and type check pass.
- Turbo would not start on this machine, so I ran each package's own command.
- The small scripts I used to show things were thrown away. No product code was changed.

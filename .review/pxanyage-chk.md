Round: 1 (the one check)
Findings: 8
Blockers: 0
Majors: 4
Minors: 4
Tests: fail (one test breaks because of this change once it meets main; the other failures are the same on main)
Verdict: not ready to land. Points 1, 3 (in the main) and 4 are met. Point 2 is not: someone who said they are under 18 is still shown or given 18+ places in several parts of the app. None of the four majors is new: main has the same gaps.

# pxanyage: is the new age rule right?

Checked: `origin/claude/age-verification-storage-cw5p35` at `01355a87e`, merged on this machine with `origin/main` at **`ce15cfbc15dbe0c4f4889925a77819d54b07d83b`**. The merge was not pushed. Main had not moved when the check ended.

"Shown" means I made it happen with made-up people and places on a local database. "Read" means code only.

## The four points

| Point | Met? | How I know |
|---|---|---|
| 1. Nobody is asked an age, and a missing age blocks nothing | **Yes** | Shown: two people who said nothing vote on, lock and swap to 18+ and 21+ bars. Read: the age card, the age words in the sign-up tick and the party tick are gone from web and phone, and the WhatsApp first message asks nothing. |
| 2. People who said they are under 18 are still not offered 18+ places anywhere | **No** | See the table below and majors 1 to 4. |
| 3. Plain labels | **Mostly** | "18+, bring ID" or "21+, bring ID" shows on places, plans, search, Today and parties. Minor 2 is the gap. |
| 4. Terms, privacy, product doc 12, decision 58, lawyer checks | **Yes** | Read in all of them. The lawyer's two questions are in `docs/OPEN-ITEMS.md`. |

## The added rule: "said under 18" is its own value

**Met.**

- It has its own column, `users.said_under_18`. False means no answer.
- Older unclear answers count as no answer. Shown by the branch's own test. The database step changes no old row.
- Nobody is asked again: no screen asks, and the terms keep their version.
- The hand-over says all this, and that a tester who once said "no" must turn the new switch on. It rests on "only our own test accounts exist". I did not look at any live database either.

## Where someone who said they are under 18 is protected, and where not

| Part | Protected? |
|---|---|
| Ranked search and feeds, signed in (phone) | Yes, shown for search; the ranking tests cover both |
| Group plan: an 18+ place, event or thing to do with its own limit | Yes, shown |
| Tilly in Ask, signed in | Yes: the person's age limit is set to 17, shown; the filter itself is read and tested |
| Ideas for a group plan, alerts for saved and favourite places, 18+ parties | Yes, by their tests |
| WhatsApp | Nothing to leak today: a real chat gets no place ideas from Tilly (read) |
| Web pages for browsing | **No** (major 1) |
| Trending, event lists, things to do, place search by name | **No** (major 2) |
| Group plan: an event or thing to do whose venue is 18+ | **No** (major 3) |
| "I decide" plans and booking | **No** (major 4) |

## Majors

All four are the same on main. They count here because the brief asks for "anywhere", decision 58 says "not offered or given", and the new switch promises "we leave out 18+ and 21+ places for you".

1. **On the web, the switch changes nothing while browsing.** Home, Explore, Search, Map and Events are fetched as if nobody is signed in (`apps/web/src/consumer/lib/server-api.ts:6`, used by each page). So a signed-in person with "I'm under 18" on sees the same 18+ places as anyone. Read.
   Fix: for a person who turned it on, fetch these lists as them or leave the 18+ cards out on the page. Until then, the switch on the web should not promise it.

2. **Trending and the plain lists do not look at the answer.** Shown for each:
   - Trending rows in Today (`apps/api/src/modules/places/today.ts`, `trendCard`). The ranked rows leave the place out, and then the trending rows put it back. The branch now reads the age here for the label, so it can also use it to leave the card out.
   - Trending now (`apps/api/src/modules/places/trending.ts:103`).
   - Event lists and place search by name (`apps/api/src/modules/places/routes.ts`, `listEvents` and `searchPlaces`), used by the phone's Tomorrow screen and by adding a place to a plan.
   - Things to do (`apps/api/src/modules/activities/routes.ts`, `listActivities`).

3. **A group plan forgets the venue's limit.** An event with no limit of its own at an 18+ venue can be picked while someone in the group has said they are under 18. The same goes for a thing to do at an 18+ place. Shown for both. The cause: the plan reads only the event's or the thing's own limit (`apps/api/src/modules/plans/engine.ts:448` and `:461`). Decision 7 says the venue's limit wins, and this branch's own label on that same event says "18+, bring ID".
   Fix: use the stricter of the two limits there, as the label does.

4. **"I decide" plans and booking do not look at the answer.** Shown: a person who said they are under 18 could make such a plan at an 18+ place, confirm it and record a booking there. Tilly's booking suggestions also named an 18+ demo venue to them (`apps/api/src/modules/bookings/agent/routes.ts:43`). The hand-over lists the "It's on" part as a known limit, but not booking.
   Fix: one check in the plan's "It's on" and in both booking routes, using `private.said_under_18`, and an age filter on Tilly's list. "We decided in the chat" needs the same choice (read only).

## Minors

1. **It no longer merges cleanly, and one test then fails.** Main took the closed-places work (pxclosed) after this branch finished.
   - Three files clash: `guests/routes.ts`, `plans/loop.ts` and `plans/routes.ts` under `apps/api/src/modules/`. Both sides must stay: the closed words and the age label, main's new refusal words with this branch's `OWN_UNDER_18`. I did that for this check and nothing was lost.
   - `apps/api/test/contract/plans-closed-place.test.ts`, "a person's need is never named", then fails. It uses a missing age to rule a place out, which no longer happens. With the person saying they are under 18, all 14 tests in that file pass. The product is right; the test needs that one line.

2. **The label misses the venue's limit on some pages.** The event page shows only the event's own limit, so an event at an 18+ venue can show no age at all (shown for the API answer, read for the web and phone page). The same goes for a thing to do at an 18+ place. The plan shows the right label for the event.

3. **An older installed app can switch the protection off.** Its sign-in tick said "I am 18 or older" and still sends that. If someone turned on "I'm under 18" and later signs in on an old version, the answer is cleared without a word (read). Only test accounts exist, so it is small. It goes away once no old version is in use.

4. **`/me` on the web is at 299.6 KB of 300.0 KB.** It passes. The next change to that page may not.

## Tests

On the merge, with main at `ce15cfbc1`:

```
API, all 148 files        Tests  2 failed | 1920 passed | 10 expected fail (1932)
API modules, own settings:
  advisory                Tests  39 passed (39)
  consents                Tests  31 passed (31)
  editorial               Tests  6 passed (6)
  freshness               Tests  20 passed (20)
  whatsapp, offline       Tests  20 passed | 9 skipped (29)
  whatsapp                Tests  82 passed (82)
  ask                     Tests  124 passed (124)
  takes                   Tests  143 passed (143)
  seen                    Tests  20 passed (20)
contracts                 Tests  363 passed (363)
huddle engine             Tests  273 passed (273)
fixtures                  Tests  37 passed (37)
ranking                   Tests  345 passed (345)
ranking, database         Tests  137 passed (137)
notify                    Tests  278 passed (278)
notify, database          Tests  116 passed (116)
WhatsApp service          Tests  870 passed (870)
agents                    Tests  2380 passed (2380)
web                       Tests  2505 passed (2505)
web first screens         63 measured, 0 over 300.0 KB; biggest /me at 299.6 KB
phone                     Tests  1 failed | 2106 passed | 2 skipped (2109)
site                      pass 26, fail 0
store listing             Tests  73 passed (73)
SQL, supabase/tests       total 5693 checks, 1 failed
SQL, ranking              total 299 checks, 2 failed
SQL, notify               total 27 checks, 0 failed
```

Type checks pass: API, web, phone, site, contracts, ranking, huddle engine, fixtures, agents, WhatsApp, notify, admin. Lint passes on the changed files of every package except the site, which I did not lint.

| Failure | On main too? |
|---|---|
| `plans-closed-place.test.ts`, "a person's need is never named" | **No.** It passes on main and fails with this change (minor 1) |
| `plans-late-close.test.ts`, "a vote that lands before the worker's lock look does not put it off" | Yes, run on main |
| Phone snapshot "Ask (answer)" | Yes, run on main |
| SQL `015_b09_api_test`, check 14 | Yes, run on main |
| SQL `b25_001_rights_test`, checks 3 and 14 | Yes, run on main |

## Limits of this check

- The ranking database tests need made-up menus that a trigger on main drops. I switched that trigger off in my throwaway database, as the builder did. Without that, 135 of the 137 are skipped.
- Turbo would not start on this machine, so I ran each package's own command.
- Not looked at in a browser by hand or on a real phone. The browser party script was not run.

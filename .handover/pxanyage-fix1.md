# pxanyage-fix1

Status: finished
Model: opus. Effort: medium.

Someone who said they are under 18 is no longer shown or offered 18+ and 21+ places. Nobody is asked an age, and no answer blocks nothing.

## What changed

Main was merged twice: at the start, and again when it moved (up to `dfcf13d55`). Both sides are kept in every clash.

**The four majors**

1. **Web pages.** Our web server cannot see who is signed in. While a person says they are under 18, their browser now holds one small cookie, `pl_u18`. The web server passes it to the API as a header, `x-leave-out-18`, and the API leaves the places out. The header can only take places away. When the switch changes, the page is drawn again. The cookie goes when they take the answer back or sign out. It is in the cookie note.
2. **Lists.** Trending now, the trending rows in Today, events, place search by name, things to do, editors' picks, collections, saves, friends' visits and reviews (Seen), and the guest-link place search all leave them out. An 18+ page opened from a link says "That place is 18+, and you told us you're under 18."
3. **Group plans.** An event or thing to do now takes the stricter of its own limit and its venue's.
4. **"I decide" and booking.** Refused: making or changing an "I decide" plan to an 18+ place, "It's on", "We decided in the chat", your own booking, the desk's hold, Tilly's draft and send. Tilly's list and suggestions leave these places out. A party at an 18+ venue is covered too. Only the person concerned is told why. Others read "doesn't fit everyone's needs".

**The minors**

1. The clashes are resolved. "A person's need is never named" now has the person say they are under 18.
2. Event pages and things to do show the stricter limit.
3. An older app's "I am 18 or older" tick no longer switches the protection off. Only the person's own switch does.
4. `/me` is at 299.8 KB of 300.0 KB. It passes, but there is almost no room left.

The rule lives in one place: `apps/api/src/lib/age.ts`. The main new test is `apps/api/test/contract/under-18-everywhere.test.ts`.

## Tests

```
API, all files, in three parts (each on its own database)
  part 1                  Tests  635 passed | 1 expected fail (636)
  part 2                  Tests  5 failed | 641 passed | 9 expected fail (655)
  part 3                  Tests  694 passed (694)
  part 2's files run again after the test fixes
                          Tests  41 passed (41)   under-18, today, editorial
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
web                       Tests  2557 passed (2557)
web first screens         63 measured, 0 over 300.0 KB; biggest /me at 299.8 KB
phone                     Tests  1 failed | 2147 passed | 2 skipped (2150)
contracts                 Tests  365 passed (365)
huddle engine             Tests  273 passed (273)
ranking                   Tests  353 passed (353)
agents                    Tests  2384 passed (2384)
fixtures                  Tests  37 passed (37)
```

Type checks pass: API, web, phone. Lint passes on the changed API and web files.

Failures, all on main too by the review:

- `plans-late-close.test.ts`, "a vote that lands before the worker's lock look does not put it off".
- Phone snapshot "Ask (answer)".

The full API run first had 5 failures. One is the late-close test above. Three were in `today.test.ts`, whose stand-in database lacked a call. One was my new test for Tilly's suggestions: its sentence did not hold the venue's full name, so other made-up venues came first. The last four were fixed in the tests and pass on the same database. The editors' picks query was also simplified after that run; its tests were run again. The whole API suite was not run a second time.

On the built web app I also opened nine pages with and without the cookie. Eight ask the API to leave the places out when the cookie is there. `/activities` has no page of its own.

## Done when

- Main merged in: **done**.
- Four majors fixed: **done**.
- The test that breaks on main: **done**.
- Minors: **1 to 3 done**; 4 still passes and is not made smaller.
- Nobody asked an age, no answer blocks nothing: **done**, tested in each new test with a person who said nothing.
- API tests, API modules, type checks, web first-screen check: **run**, counts above.

## Known limits

- Database step `20261224030000` must go in before the API. This work adds no new step.
- A friend can still put an 18+ place on a plan. It stays on the list with "18+, bring ID", but it cannot be picked while someone who said they are under 18 is in.
- Someone who said it can still join a plan that is already locked on an 18+ place.
- A guest without an account has no way to say it.
- On a browser that has just signed in, the first page may show 18+ places until it is drawn again, a moment later.
- A host who said it cannot save changes that name an 18+ venue again on a party already there.
- `scripts/db-start.sh` stopped here on a newer Docker (it did not make its network). I made the network by hand and did not change the script.
- Not looked at by hand in a browser or on a phone. SQL tests were not run: no SQL changed here.

## What is left

- A re-check of this branch, then landing it.
- `/me` needs to lose some weight before anything is added to it.

## Founder said

Nothing was typed in this session.

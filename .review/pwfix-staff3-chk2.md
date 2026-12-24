# pwfix-staff3-chk2: last check of takedowns, pause and console facts

Checked: `claude/pwfix-staff3-fix1-mk0wt8` at `ca8cd1fc3`, merged with `origin/main` at `d81b4a092`.
Answers: `.review/pwfix-chk-j.md` on `claude/pwfix-chk-j-review-eqmjvd`.

Tests: pass

| | Count |
|---|---|
| Blockers | 0 |
| Majors from this work | 0 |
| Majors older than this work | 1 (TK-M1, for its own small task) |
| Minors | 5 |

**The earlier blocker and both earlier majors are closed. This work can land.** TK-M1 is on main today. Landing this neither causes it nor makes it worse.

This repository is public, so faults are described by what a person sees, with no steps.

## The merge

Main moved during this check, from `232fbb6a3` to `d81b4a092` (597 files). On the older main there was no clash. On the newer one ten files clash. The merge is pushed to this check's branch, `claude/pwfix-staff3-chk2-6mebf0`. **Land that branch, not the fix branch.** A plain "keep main's side" would put the hour-long kept answers back.

| Clash | Kept |
|---|---|
| `STATUS.md` | Every entry |
| `Countdown.tsx`, `1-f11-admin-verification.spec.ts` (console) | Main's "tell the founder now", the fix's "act now" |
| `bookings/agent/routes.ts` (three places) | Both the pause check and main's under-18 check |
| Event card, place card, place photo | The fix's fresh reads, with main's `forViewer: false` |
| Place page | Fresh events, with main's under-18 header on Takes |
| `sitemap.ts` | The fix's half-minute shared reader, same for everyone |
| `server-api.ts` | Main's under-18 header; nothing kept unless asked |

Two small things were written here because the merge needed them, so they have had no second pair of eyes:
- The half-minute shared reader now keeps answers for people under 18 apart from everyone else's. Without that, one could be shown the other's. It has a new test in `under18.test.tsx`.
- Main's sitemap test (`terms-listed.test.tsx`) knew only the old reader. Its stand-in was renamed.

## The four things asked first

| Question | Answer |
|---|---|
| Does a taken-down listing leave lists and the sitemap? | **Yes.** Seen on a production build with a real API and database. |
| Does the pause really pause? | **Yes.** Seen live for Ask, and in tests on the real worker for bookings. |
| Are fresh reads on the event share card kept? | **Yes**, with main's "called off" words. |
| Are the database step numbers unique? | **Yes.** 157 steps, 157 numbers, with main's three new ones. |

## Earlier faults

### J-B1, blocker, two steps with one number: closed
- All 157 steps built from zero. The two new ones then ran twice more with no error.

### T-M1, major, lists still named a hidden listing: closed
- A made-up place and event were hidden through the staff functions. The next visit to Home, Explore, Events, search and the map named neither. Their own pages gave "not found".
- The sitemap named them for up to half a minute, then did not (seen at 48 seconds, and at 36 on the merged build). The console now says so.
- Seen twice: before main moved, and again on the merged build.
- With the fix undone for Home, and for the event card, the tests of each fail.

### P-M1, major, a booking caught by the pause was told something untrue: closed
- The request is held and nothing goes out. The organiser reads "Your request has not gone out yet", is told once, and can call the venue or withdraw.
- After the lift it goes, inside sending hours. If it no longer can, they read "Your request was not sent" or "did not go out in time". Nobody says the venue was tried.
- With the hold undone, all 7 of its tests fail.

### Earlier minors
- Closed: T-N2, T-N3, P-N1, P-N2, P-N3, C-N1, C-N2, C-N3.
- Open, and said in the hand-over: T-N1, P-N4.

## Major, older than this work

### TK-M1. A deleted Take can still show on the place page
- The web asks before a delete: "It goes from the place page, your profile and your friends' feeds." On the place page that is not yet true.
- **Seen:** a made-up Take was deleted. More than five minutes later (313 seconds) the next visitor to the place page still read it. The visitor after that did not. On a quiet page that first visit can come days later. On the merged build it also still showed right after the delete.
- What shows is the person's own words and first name. The API no longer gives them; the web page keeps an old answer. It is the same cause as T-M1. From the code, a Take that staff remove, or one from a deleted account, behaves the same way.
- It counts because friends will write Takes in the test, and the words promise something that did not happen.
- **Fix:** read the place page's Takes, ratings and dishes fresh, as the rest of that page now is, with a test beside the others in `listing-reads.test.ts`.
- **Where:** `apps/web/app/(consumer)/_lib/takes.ts`, the three `revalidate = 300` defaults (`placeTakes`, `placeDishes`, `placeRatings`).

## Minors
1. **T-N1, still open, staff only.** A listing that was never published, hidden by a request from before this step, is published if that request is rejected. Look at open requests when the step goes in.
2. **P-N4, still open, staff only.** `category_batch.py` does not read the pause. A person runs it by hand and it writes to no database.
3. **A second try after a failed send is not held by a pause** (from the code, and in the hand-over). No message leaves. Nothing makes one for the demo venues. Add it before real venues are on.
4. **The notice is a little too wide** (from the code). When only one venue or one city is paused, it still says "Tilly is off for now". The booking page gives the right reason.
5. **The console sentence leaves one thing out** (from the code). It says lists follow at once. The venue name under an event on the Events page can take up to half a minute.

## Tests

On the merged code:

```
API booking: pause, plan moved                 Test Files  2 passed (2)      Tests  51 passed (51)
API booking agent, hand-offs, guest Ask, picks,
  route table                                  Test Files  5 passed (5)      Tests  89 passed (89)
API admin and every takedown test              Test Files  10 passed (10)    Tests  162 passed (162)
API Ask module, in two parts                   Test Files  17 passed         Tests  142 passed (84 + 58)
API whatsapp                                   Test Files  11 passed (11)    Tests  99 passed (99)
API whatsapp, offline, with Postgres           Test Files  5 passed (5)      Tests  39 passed (39)
Console, database                              Test Files  11 passed (11)    Tests  260 passed (260)
Console, unit                                  Test Files  23 passed (23)    Tests  226 passed (226)
services/agents: finder, booking, guardrails   Test Files  11 passed (11)    Tests  1521 passed (1521)
services/notify                                Test Files  15 passed (15)    Tests  281 passed (281)
services/whatsapp people                       Test Files  7 passed (7)      Tests  245 passed (245)
Web: listing reads and neighbours              Test Files  128 passed (128)  Tests  2106 passed (2106)
Discovery, test_pause.py, on Postgres          ..... [100%] (5 tests; this run prints no count line)
Database (pgTAP), 28 files                     3962 ok, 0 not ok
Type checks: web, console, API, agents, notify, WhatsApp     clean
Lint of the changed TypeScript files in those six            clean
Web production build                                         passes
```

The first web run on the merged code had 1 failure, the sitemap test named above. The same suites also passed before main moved.

**Live, before main moved:** Ask gave options, then with everything paused said "Tilly is off for now. You can still search our places and events." and started no run, then answered again after the lift.

**Not run:** the full suite, the browser takedown flows, the takedown drill, the first-screen size check and the mobile app.

**Older, not from this work:** `pnpm build` of the WhatsApp service fails, as `STATUS.md` says. That failed build leaves four made files in `services/whatsapp/evals` (`people-*.js` and `.d.ts`), and they are now committed on main. They can go.

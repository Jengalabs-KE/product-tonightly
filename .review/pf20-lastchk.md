# pf20: the last check after the last fix

- **Blockers: 0**
- **Majors: 0**
- **Minors: 4** (1 new, 3 known from the check before)
- **Tests: fail.** One failure comes from this branch (minor 1, a three-line fix). The other failures are already on `main`.

**Verdict: ready to land, with minor 1 fixed in the landing commit.**

**Look at this first, it is on `main` and not from pf20:** nobody can join a plan by WhatsApp since `pxguestself` (`4ea9f21b8`). See "Already on main". It needs its own fix now, whether pf20 lands or not.

What was checked: the branch `pf20-fix4-3h9qr1` at `a38981324`, merged on this machine with `main` at `c9c28b49e65db65be3dad990d7d316f97d0535c3`. The merge was not pushed. `main` moved three times during the check, so the table below says which `main` each run used.

## The two majors of the check before

| Major in `.review/pf20-c2.md` | Now | Proof |
| --- | --- | --- |
| 1. An old WhatsApp vote button said "It's on" for an event that was called off | **Closed** | The answer is now "Voting has closed, but X was cancelled. Check with the organiser." The new tests pass, and fail when the old code is put back. On today's `main` these tests fail only because of the WhatsApp join fault below. With that fault fixed they pass. |
| 2. Moving a plan off a postponed event told nobody | **Closed** | I moved a plan and ran the real sender on the test database, for a postponed, a cancelled and a normal event. The push went out each time: "New time: The time for dinner changed. See the plan." The new tests fail with the old code. |

Also closed: finding 3 (the journey tests), and finding 6 for "It's on". A message already waiting in the WhatsApp worker is now stopped when the event is called off.

## Minors

**1. [new, fix at landing] `services/agents/src/finder/extract.ts:111`. An event page that gives a day but no time loses its day.**
- `main` learned to read a day alone, such as `2027-03-05` (pxdrill, `ce05c6e89`). pf20's own check on start times asks for a time too, so it drops the day. The two met in this branch's merge of `main`.
- The test `test/start-year-first.test.ts` ("2027-03-05 is read") passes on `main` and fails on the merge. The last fix did not run it.
- Why it is not a major: no wrong date is shown and no takedown is missed. The finder keeps fewer events, and the curator gets no note about the day.
- Smallest fix, tried on the merge and then undone. Agents: 2354 passed (2354), type check clean. In `startInText`:

```ts
const m = start.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})|$)/);
if (!m) return false;
const [y, mo, d, h, min] = m.slice(1).map((x) => Number(x ?? 0)) as [number, number, number, number, number];
// ... and just before `const h12 = ...`:
if (m[4] === undefined) return dayOk; // a day alone claims no time
```

**2. [known, finding 4]** The organiser's "Check the result" message is held back when the event is off.

**3. [known, finding 5, from `main`]** The "I decide" pages say "It's on" for a cancelled event. Fix this before `I_DECIDE` is switched on in production.

**4. [known, finding 7]** "Back on: … is on again" still goes out when the event is off (`apps/api/src/modules/plans/close.ts`).

Known limits, not counted: status chips on the home screens can still say "It's on" for a called-off event, and a plan reminder already waiting in the WhatsApp worker still goes out. So `STATUS.md:263`, "say so on every plan screen", promises a little too much.

## Already on main, not from this branch

**Serious: joining a plan by WhatsApp is broken.**
- What people see: they send the join message and get no answer. They are not added to the plan.
- Why: `apps/api/src/modules/plans/routes.ts:403` reads a web header with `c.req.header(...)`. The WhatsApp worker calls the same code with no web request (`apps/api/src/modules/whatsapp/call.ts:43`), so it stops with an error.
- Since `4ea9f21b8`. Still in `c9c28b49e`.
- Smallest fix, tried and undone: `c?.req.header(GUEST_TOKENS_HEADER)`. WhatsApp failures went from 12 to the 1 or 2 unsteady ones below. Type check and lint are clean.
- The normal API test run does not include this suite, which is why nobody saw it. Run it with `pnpm exec vitest run --config src/modules/whatsapp/vitest.config.ts` in `apps/api`.

Smaller:
- `webhook.test.ts` "stores each event once" and `order-and-crash.test.ts` "keeps the delivery and cost rows" fail on and off in the same suite. They did so on `main` before the fault above.
- `tests/unit/visible-name.test.ts` finds one internal storage key with the old name (`SessionProvider.tsx`, from pxsignedout). Nobody sees it.
- The ranking database suite cannot load its made-up places (`packages/ranking/scripts/load-fixtures.ts:114-116`, a missing menu item link). With a temporary local change to the loader: 137 passed (137).

## The branch's merge of main

- I compared every line both sides added with the result. Nothing of value is lost from either side in the text. The one behaviour lost is minor 1.
- One count field: `coming`. The old `going` count from pf20 is gone everywhere.
- First screens: 63 pages measured, none over 300 KB. The plan page is **294.6 KB** (`main` alone: 296.4 KB). The closest is `/me` at 299.0 KB, the same on `main`.

## Tests

`main` used: A = `90af6932a`, B = `f8f6376d2`, C = `c9c28b49e` (newest). C only changes web and phone code, so only those were run again on it. The database steps and the database rules did not change between A and C.

| Suite | main | Result |
| --- | --- | --- |
| API, in 3 parts | B | 586 passed, 1 expected fail (587); 597 passed, 9 expected fail (606); 653 passed (653) |
| API, WhatsApp on the database | B | **12 failed, 65 passed (77).** On `main` alone, two runs: 9 failed, 64 passed (73) and 8 failed, 65 passed (73). With the one-line fix: 2 failed, 75 passed, then 1 failed, 76 passed (77) |
| API, ask | B | 118 passed (118) |
| API, other suites with their own setup | C | takes 143 passed; seen 20; freshness 20; editorial 6; advisory 39; consents 31; WhatsApp without a database 20 passed, 9 skipped |
| Web | C | 2420 passed (2420) |
| Mobile | C | Run 1: 1 failed, 2069 passed, 2 skipped (2072). Run 2: 2070 passed, 2 skipped (2072). The failure (`pf27fix.test.tsx`, onboarding) is timing: alone it passes 3 times out of 3 |
| Agents | B | **1 failed, 2353 passed (2354)**: minor 1. With the fix: 2354 passed (2354) |
| Notify | B | 278 passed (278); on the database 107 passed (107) |
| WhatsApp service | C | 870 passed (870) |
| Contracts | B | 347 passed (347) |
| Huddle engine; ranking | C | 272 passed (272); 345 passed (345) |
| Database rules (pgTAP) | A | Files=68, Tests=5543, PASS |
| Repo tests | C | 1 failed, 393 passed, 4 expected fail, 48 todo (446): the old-name key, the same on `main` |
| Browser journey | B | 16 passed (1.2m) |
| Type checks | C | Clean: contracts, notify, WhatsApp service, agents, huddle engine, ranking, api, web, mobile, tests |
| Lint | C | Clean: the same packages |

## Needed for landing

1. **Two small conflicts** with `main` at `c9c28b49e`:
   - `apps/web/app/(guest)/_components/guest/GuestApp.tsx`, imports: keep both lines (the `@tonightly/contracts` import and `next/dynamic`).
   - The same file, the "It's on" block: keep the branch's lines with `off`, and take `main`'s new words "'s plan is decided." in place of "locked the plan."
   - `tests/journey/README.md`: drop the "Simply decide … (F8)" line, keep the branch's "The table size is typed…" line.
2. **Minor 1**: the fix above, in the same commit.
3. **New numbers for the two database steps.** They must be after `main`'s latest, `20261224000100`, and stay in this order:
   - `20261222200000_pf20_01_place_verified_at.sql`
   - `20261222200100_pf20_02_privacy_promises.sql`
   - `20261224020000` and `20261224020100` are free on every branch today. With them, a database built from zero passes all 5543 checks (on main A; no database step has been added since).
4. **What refers to the old numbers:** no code and no test. Change `STATUS.md:263`. These are history and can stay: `.handover/pf20-fix2.md:49,63`, `.handover/pf20-fix4.md:7`, `.review/pf20-c1.md:82`, `.review/pf20-c2.md:81`, `.review/pf37a-r1.md:41`.
5. **Release order:** the second step adds the nightly job `takes_nightly`. Release the worker that knows this job together with it.
6. After landing, run the agents tests and the API WhatsApp suite once. The normal API run leaves the WhatsApp suite out.

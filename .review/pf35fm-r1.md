Round: 1
Blockers: 0
Majors: 1
Minors: 7 (6 were open before this branch, 1 new)
Tests: fail (5 tests and one type check; all fail the same way on `main` without this branch, none touch it)
Verdict: not ready. Both cases the last check showed are fixed. The second fault still happens by three other ordinary routes: finding 1.

# pf35fm: the link page and the lock line

Reviewed: the pf35fm branch (`guest-link-lock-messages-gbnt6m`) at `a85283041`, merged locally with `origin/main` at `ce05c6e89` (clean, not pushed). `main` then moved to `ff1ab6e55`, which already holds the pf35f part, so I put this branch's own commit on that and ran the API and web tests again.
Reviewer: a fresh session that built none of this.
"Shown" means I made it happen on the local merge with made-up data. "Read" means code only.

## The musts

| Must | Result |
|---|---|
| Major 1 closed: the link page no longer says Wanjiru locked a plan the timer locked | **Met.** Shown in a real browser: the timer locks, the link page says "It's on. Wanjiru's plan is decided." |
| Major 2 closed: "Nobody voted" when everybody did | **Partly.** Closed for a place ruled out by a limit or a Can't, by hand, by a co-organiser, by the timer, and with a guest's vote. Still there by three other routes (finding 1). |
| Every lock line true on web, phone and the link page | **Not met.** Finding 1 on web and phone; findings 2 and 3 are smaller. The link page is right. |
| Nothing reveals whose limit ruled a place out | **Met.** No name, amount or kind of limit in the result, the plan's message or the link page's data. Everyone in the plan gets the same line. In a plan of two, the words can be worked out (finding 4). |

## Major

1. `apps/api/src/modules/plans/loop.ts:455-465` (`lockedWhy`). **The app still says "Nobody picked" or "Nobody voted" when people did.** The new code only knows about places ruled out by a limit or a Can't. All three routes below were shown through the API, by hand and by the timer; the first also in a real browser. It is the reason on the decided card on web and phone, and the message in the plan's chat.
   - **"Not this one" in "Simply decide".** Two guests pick Acacia. The organiser turns it down and locks. The card says: "Journey Acacia was turned down, so Journey Baobab, the next best, comes up. **Nobody picked**, so the first option, Journey Baobab, stands. Wanjiru confirmed it." The new words are only used when the line starts with "Nobody has picked yet"; here it starts with the turned-down part (line 464, the `^`). The phone and the member page behind the link have this button; in the browser test I sent the same request the button sends.
   - **A turned-down place and a limit together.** Three options. All three people pick Acacia, one of them turns Cedar down, then a limit rules Acacia out. Line: "**Nobody picked**, so the first option, Baobab, stands." After any "Not this one", `decideLoop` lists only the turned-down places as removed and drops the ones a limit ruled out.
   - **A friend takes their place back.** In a full vote all three say In to a place a friend added, then the friend withdraws it (web and phone have the button). Line: "**Nobody voted**, so this is Plansy's best fit for the group." The build's hand-over lists this as a known limit.

   I count it as a major by the last check's own measure: the line tells the group something that did not happen, and closing that is this task. It was on `main` before; landing this branch makes nothing worse.
   - Smallest fix: do not ask why the place went. Read the votes on every place in the plan, also withdrawn ones. If anyone who is in voted, say "No votes for a place still in the running, so this is Plansy's best fit for the group." or "No picks for a place still in the running, so B stands.", and drop the `^`. I tried it on the local merge: the line is right in all three routes and in every case that already worked, by hand and by the timer. Only the four tests that hold the old words need the new ones. Add a test for each route.

## Minors

2. [open, c2 finding 7] `apps/mobile/src/features/plan/screens/Result.tsx:61`. When a co-organiser locks, the phone says "Locked by the organiser", with "Baraka confirmed it." further down. Shown on the phone's result screen in a test. It is an untrue lock line, kept as a minor because the same screen names the right person. Smallest fix: "Locked by hand".
3. [open, c2 finding 8] `packages/huddle-engine/src/v2/decide.ts:295`. In "Simply decide", when picks and fit are both equal, list order decides, but the line says "fits the group a little better". Read. Smallest fix: "A tie, 1 each, so Plansy took A."
4. [new] `loop.ts:460` and `:464`. "A place that still fits everyone" says that someone's need ruled the place out. In a plan of two, the one with no limit then knows it is the other's. The app already says "doesn't fit everyone's needs" elsewhere, so this is not a new kind of hint, but it is now in the chat for good. The wording in finding 1 ("still in the running") takes it away.
5. [open, c2 finding 5] `loop.ts:339`. After the lock the API still sends the line from before it in a second field: "Nobody voted ..." beside the new line, or "Wanjiru is asked to confirm." Shown. No screen shows it today (read).
6. [open, c2 finding 4] "The first option, B" can be the second one on the screen. This branch fixes it for picks on a ruled-out place, not when nobody picked at all. Read.
7. [open, c2 finding 3] On a full tie the organiser is still not asked which place. Nilay's choice, A or B in `.handover/pf35f.md`.
8. [open, c2 finding 6] A lock by hand after the voting time, before the timer has run, can leave out that Wanjiru confirmed. Nothing false is said. Read.

## Also seen, not counted

- **Landing:** `main` already has pf35f as its own commit (`eab21769f`), so merging this whole branch conflicts in five files. Pick only `a85283041`: its code goes on clean, and only `.handover/pf35fm.md` needs a hand. This also leaves out the merge commit whose message names an AI vendor (decision 146).
- If the only voter dropped out, the line says "Nobody voted". The last check accepted that, so I left it.
- Plans already locked keep the old line. The link page is right for old plans too.
- **The journey's sign-up helper is still broken on `main`** (`tests/journey/support/steps.ts:11`). Third report. The edit: `page.getByRole("link", { name: "Create account" }).first().click()`.

## Tests run

Local PostgreSQL (Supabase in Docker), all 139 migrations.

The new tests do their job. On `ff1ab6e55` without the fix: API `4 failed | 15 passed (19)`, web `1 failed | 1 passed (2)`, the right five.

**On `ff1ab6e55` with this branch's commit**

```
Web, whole package
 Test Files  145 passed (145)
      Tests  2241 passed (2241)
Web first-screen check
First screens: 63 measured, 0 over 300.0 KB; biggest /me at 298.0 KB.
API, whole package, in 3 parts at once
      Tests  2 failed | 653 passed (655)
      Tests  2 failed | 539 passed | 9 expected fail (550)
      Tests  1 failed | 544 passed | 1 expected fail (546)
```

The API run used databases left from the first run. Four of its five failures come from that (left-over rows, and one made-up id that held "123"). On fresh databases those tests pass, with and without this branch. The fifth is `approvals-standing`, below.

**On `ce05c6e89` merged with this branch**

```
API, whole package, in 3 parts at once
      Tests  531 passed | 1 expected fail (532)
      Tests  540 passed | 9 expected fail (549)
      Tests  2 failed | 624 passed (626)
API, the module runs with their own settings (9)
  takes 143, freshness 20, editorial 6, advisory 39, consents 31, seen 20: all passed
  ask       1 failed | 116 passed (117)
  whatsapp  2 failed | 71 passed (73);  offline  20 passed | 9 skipped (29)
Web, whole package
      Tests  1 failed | 2240 passed (2241)
Web first-screen check
First screens: 63 measured, 0 over 300.0 KB; biggest /me at 298.0 KB.
Phone, whole package
 Test Files  123 passed (123)
      Tests  1959 passed | 2 skipped (1961)
Tests package
      Tests  1 failed | 393 passed | 4 expected fail | 48 todo (446)
Decision rules
      Tests  269 passed (269)
Journey, all 16 cases and 2 of my own, with the helper edit (not committed)
  18 passed (2.1m)
```

The 16 include 6 known-fault cases that are expected to fail.

Type checks: api, web and mobile clean (api and web again on `ff1ab6e55`). `tests` has 5 errors. Lint on the changed files: clean.

**What failed, and why none of it is this branch.** Each of these fails the same way on `main` alone:

- `apps/api/test/contract/approvals-standing.test.ts`, "a table time outside the window asks the organiser".
- `apps/api/src/modules/ask/test/level1.test.ts`, "with every free host at its limit".
- `apps/api/src/modules/whatsapp/test/order-and-crash.test.ts` and `webhook.test.ts`, one each.
- `tests/unit/visible-name.test.ts`: six code lines that hold the old name.
- The `tests` type check, in `services/agents/src/live/config.ts` and `model/config.ts`.

Two more failed once, with everything running at the same time, and pass alone: `apps/api/test/cost-map.test.ts` (too slow) and `apps/web/src/consumer/test/pf27fix.test.tsx` (it also failed once on `main` alone, so it is unsteady).

Not checked: a real phone (phone results are from its screen tests), and the "Not this one" button itself by tapping.

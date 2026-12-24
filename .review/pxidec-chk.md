# pxidec-chk: check of the four "I decide" fixes

Round: 1
Findings: 3
Blockers: 0
Majors: 0
Minors: 3

Checked: `claude/pxidec-fix-r9cgym` at `10df55ed2`, merged locally (not pushed) into `origin/main` at `e42fed418`. No conflict. `main` then moved to `9da3f1079` (marketing site pages only); it still merges with no conflict, and no test was run again for it.
Reviewer: a session that did not write this code. Report only, nothing fixed. Made-up data only.

In short: the four findings are closed as they were written, except one phone screen that was missed (finding 1). Nothing near the fix broke.

## The four findings

| Finding | API | Web | Phone |
| --- | --- | --- | --- |
| idecide-c2, 1: "Still coming?" after the end | **Closed.** A member gets 409 `plan_closed` and the count stays. | No screen makes this call for a member. The guest's version was closed before. | No screen makes this call. |
| idecide-c2, 2: answers from an old page | **Closed.** A time answer with an old `rev` gets 409, and the current `rev` is taken. | **Closed before this fix.** The organiser's and members' page and the guest link send `rev`. | **Closed** for the time answer, the vote (also one that waited offline) and "Can't make it" on the plan screens. **Open** on the night screen (finding 1). One rough edge (finding 2). |
| idecide-c2, 3: Hebrew name back to front | Not involved | **Closed.** The name is left out of the picture. | Not involved |
| pf20-c2, 5: "It's on" for a cancelled event | **Closed, already on main.** "It's on" is refused, and the headline and messages say the event was called off, also after "It's on" and after "bring it back". | **Closed, already on main.** | Its result screen has its own "called off" headline, by reading. |

On idecide-c2, 3: the fix leaves out more scripts than the report asked for. That is right. I drew them: Hebrew runs backwards, Hindi vowel signs land in the wrong place, a Thai tone mark is lost, and the Arabic name made the library fail. Russian, Greek, Vietnamese, Chinese and Korean draw correctly and are kept.

## Findings

1. [minor] `apps/mobile/src/features/night/screens/Night.tsx:420`. **"Can't make it" on the night screen still sends no `rev`.** This screen builds its own small plan object (`id`, `myState`, `status`) for the button, without `loop`. `loop` is optional, so the type check does not notice.
   - How to trigger: the plan is on, the organiser changes the time, a member whose night screen still shows the old time taps "Can't make it". Proved on both sides: the phone sends `{"state":"out"}` alone, and the API saves it. With the old `rev` the API refuses it.
   - Why it matters: the night screen is the one people use once a plan is on. The hand-over says "Can't make it" now sends the `rev`; that holds for the other screens only. Rated minor like the finding it belongs to: one person's own answer, and they can take it back.
   - Smallest fix: add `loop: n.q.data?.plan.loop` to that object, and one test in the night screen tests. Not tried.

2. [minor, new with this fix] `apps/mobile/src/features/plan/screens/PlanHome.tsx:241` and `:280`. **After a refused "Another time", the message is hidden and a second tap goes through.** The message is drawn on the page, under the open sheet. The plan is read again, so the next tap carries the new `rev`.
   - How to trigger: open "Another time", the organiser changes the time, tap "Suggest this time", then tap it again. Proved in a test: the message is not inside the sheet, the sheet stays open, and the two calls carry `rev` 5, then 6.
   - Why it matters: the person sees nothing happen, taps again, and is counted for a time they were not shown. The times they picked are saved as they chose them. A hidden error in this sheet is older than the fix; the silent second tap is new.
   - Smallest fix: call `setOtherOpen(false)` in the `conflict` branch, so the message and the new time are both in view. Not tried.

3. [minor today, must be fixed before `I_DECIDE` is on in production] `apps/api/src/modules/plans/i-decide-state.ts:169` and `i-decide.ts:150`. **A postponed event can still be put "on".** `calledOff` covers cancelled only. The hand-over names this as a known limit.
   - Proved: with the event postponed, "It's on" is accepted, and the headline and the message to send read "It's on: Test Gig ...".
   - pf20-c2 described the cancelled case, which is closed. Its suggested fix, and the STATUS line it quotes, cover postponed too. Other plan screens already say so.
   - Smallest fix: pass the event's status on, refuse "It's on" for postponed as well, and use the words of `eventOffHeadline`.

## Did the fix break anything near it?

No.

- **Answers from an old page.** Only a change of time or place makes an answer old. A version that moved for another reason does not refuse a current answer. An app that sends no `rev` is still accepted.
- **The phone outbox.** A waiting vote keeps the `rev` from the tap. A refused one is dropped with a note and the plan is read again; it is not retried. A vote for a place that was replaced is refused too. Votes saved by an older build have no `rev` and still send.
- **Cancelled plans.** "Still coming?" and a time answer both get `plan_closed`.
- **Ended plans.** "Still coming?" works until the end. When a confirmed table runs past the plan's own end, it stays open until the table's end.
- **Ordinary plans.** Not touched: "Still coming?" after the end is saved as before, and a `rev` sent with a time answer is ignored.
- **`I_DECIDE`.** The branch does not touch the switch.

## Notes, no action needed to land

- "Still coming?" takes no `rev`, so a "no" from an old page would count. No app screen makes this call today. Add `rev` when one does.
- Put the API live before the next phone build, as the hand-over says: the API of today refuses a time answer that carries `rev`, on any "I decide" plan.
- Not from this branch: `services/whatsapp` does not build on the merge (`rootDir` errors for `evals/people-run.ts` and `people-cases.ts`). The branch changes nothing there. Its files were still written and the tests here ran.

## Tests

Tests: pass

On the merge with `main` at `e42fed418`, on a local database built from all 163 migrations:

- API, "I decide", cancel, seats, coming, restore, slots, move: `Test Files  7 passed (7)`, `Tests  131 passed (131)`
- API, lock line, alone, closed place, told time, version, rules, night, hand-over: `Test Files  9 passed (9)`, `Tests  144 passed (144)`
- API, `test/guests`: `Test Files  11 passed (11)`, `Tests  174 passed (174)`
- API, plans, change alerts, messages: `Test Files  3 passed (3)`, `Tests  27 passed (27)`
- API, plan flow, privacy, plan guests: `Test Files  3 passed (3)`, `Tests  26 passed (26)`
- Phone, `features/plan` and `features/night`: `Test Files  25 passed (25)`, `Tests  468 passed | 2 skipped (470)`
- Web, guest pages, plan pages, "I decide", called-off: `Test Files  78 passed (78)`, `Tests  1179 passed (1179)`
- Contracts, all: `Test Files  30 passed (30)`, `Tests  378 passed (378)`
- Type check, contracts, API, phone, web: clean
- Lint, the changed files (all of `features/plan` on the phone): clean

The new tests do test the fix. With `main`'s source put back, they fail: API `Tests  2 failed | 30 passed (32)`, phone `Tests  4 failed | 61 passed (65)`, web `Tests  1 failed | 55 passed (56)`.

The API ran in five parts. One part first ran past my time limit with no result; it was split and passed. The probes behind the findings were temporary and are not in the repository.

Not run: a real phone, browser journeys, the rest of the API, web and phone suites, GitHub Actions.

Verdict: ready to land. No blocker and no major. Findings 1 and 2 are about a line each and can go in the next phone build. Finding 3 must be done before "I decide" is switched on in production.

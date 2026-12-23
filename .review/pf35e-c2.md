Round: 2 (check of the first fix)
Blockers: 0
Majors: 0
Minors: 8 (3 new to this review, 2 left by the fix, 3 still open from round 1)
Tests: pass (one unsteady test failed in the first of two full web runs; it fails now and then on `main` alone too)
Verdict: ready to land. The major is closed on every web page and in the shared message. Three notifications still carry the same wrong words (finding 1); fix those next.

# pf35e: check of the first fix

Reviewed: the fix branch ending `fix1-review-42kvmn` at `c41576c5b`, merged locally with `origin/main` at `11a3e8cd56ae112c7ede3b66183d34f8dbf7ed05`. The merge was clean and was not pushed. `main` had not moved when I finished.
"Shown" means I drew it or ran it with made-up data. "Read" means code only.

## Is the major closed everywhere?

**On the web, yes.** I drew the plan page for 40 cases: both modes, organiser and friend, one-place and pick-a-place plans, with no place, one, three, and every place gone.

| Round 1 said | Now, on a Simply decide plan |
|---|---|
| WhatsApp message says "Pitch a spot and vote" | "Pick the place that works for you", or "Say if you're in" on a one-place plan. Shown. |
| A friend sees "No pitches left. Everyone gets 0." | No counter and no button. Shown. |
| With no place, a friend's main button is a dead end | No button. "No places yet. The organiser adds them." Shown. |
| The organiser reads "so the crew can pitch and vote" | "so the crew can pick a place". Shown. |
| The organiser reads "Everyone gets 3" | "You can add up to 3." Shown. |

The full vote still says "Pitch a spot and vote". A friend who may add places still gets the button, because the page follows the server's own limit for that person.

**Outside the web pages, not fully.** See finding 1.

## Did the fix break anything?

Nothing found. The guest page with places is unchanged, and all 64 guest browser tests pass. The plan page is 295.5 KB.

The new tests are real. I took out seven parts of the fix one at a time, and a test failed each time. Two small parts have no test (finding 5).

## Findings

1. [minor, the one to do next] `services/notify/src/templates.ts:127`, `:137`, `:156`. **Three notifications still tell friends to pitch on a plan that refuses it.** They go to phones and show on the web's Activity page. I drew the words; I read when they are sent.
   - Let in after asking to join: "You're in the dinner plan. Pitch a spot or vote."
   - Reminder while the plan has no place yet: "Got a spot in mind? Pitch a place for dinner." It goes out by itself (`apps/api/src/modules/plans/night.ts:75`).
   - Opened again: "Wanjiru opened the plan again. Pitch and vote."
   - Why it is not a major: the plan page they open now says the right thing and has no dead end. The first needs join approval, which is off by default. The second needs a plan left empty until half-time. `main` already sends these for Simply decide plans made on the phone. This branch makes them more common.
   - Smallest fix: give the template the plan's mode, and say "pick" when it is "simple". Send no "pitch" reminder to friends on such a plan.

2. [minor] `apps/web/src/consumer/components/PlaceActions.tsx:120`, `:150`. **"Suggest to plan" on a place, event or activity page lists plans the friend cannot add to.** Tapping "Pitch it" gives "In Simple mode the organiser offers the places. Pick one of them." The reason is given, but only after the tap, and "Simple mode" is not a name the web uses. Read. Already on `main`; more common now.
   - Smallest fix: put the mode in the plan list the API sends, and leave these plans out for friends.

3. [minor, on `main` too] `apps/web/src/consumer/plan/kit.tsx:295`. **On a full vote the organiser reads "Everyone gets 6. Make it count."** Friends get one each. Shown, with the server's limits. The fix corrected this line for Simply decide only.
   - Smallest fix: use "You can add up to 6." for the organiser there too.

4. [minor, round 1 number 4, not done] **The plan page still talks of voting on a Simply decide plan:** "Votes close in", "They vote from the link", "Remind them to vote", "When voting closes". The reminder a friend gets says "we still need your vote". A one-place plan is still headed "Pitch and vote", though the web cannot make one. The meaning is clear enough.

5. [minor, left by the fix] **Two small parts have no test.** "Say if you're in" (`PlanSections.tsx:43`) and "More options: Vote together is picked" (`NewPlan.tsx:234`) can be changed and every plan test still passes.

6. [minor, left by the fix] `PlanSections.tsx:43`. **A link shared before any place is added says "Pick the place that works for you".** The friend then reads "The places are on their way." Shown. True, but a step early.

7. [minor, round 1 number 5, not done] **The voting time and join approval still show on the form.** This needs Nilay's choice.

8. [minor, round 1 number 6, not done] `tests/journey/faults.journey.ts:131`. **The F8 case still passes if only "More options" is on the page.**

Round 1 numbers 2 (guest page with no place) and 3 (hidden choice) are closed.

## Tests run on the local merge

| What | Result |
|---|---|
| Web, every test, first run | `Test Files  1 failed \| 146 passed (147)`, `Tests  1 failed \| 2268 passed (2269)` |
| Web, every test, second run | `Test Files  147 passed (147)`, `Tests  2269 passed (2269)` |
| Type check, web | clean, exit 0 |
| Lint, web | clean, exit 0 |
| Production build, web | passed, exit 0 |
| First-screen check | 63 measured, 0 over 300.0 KB. "Budget kept." |
| Plan page, first screen | **295.5 KB of 300.0 KB** |
| `/plans/new`, `/plans`, guest page | 287.7 KB, 291.6 KB, 275.1 KB; the biggest page is `/me` at 298.0 KB |
| Guest browser tests, phone and desktop | `64 passed` |

**The unsteady test** is `src/consumer/test/pf27fix.test.tsx`, "a refused refresh clears kept plans and opened links, and forgets the guest cookie". Run alone eight times each, it failed once on `main` and never on the merge. This branch does not touch it or the sign-in code. It deserves its own small task: it is about clearing a person's sign-in, so check that it is only the test that is unsteady.

Not run: the API tests, the journey folder and the signed-in browser tests. They need the local database, which is not running here. The fix changes no API code. Round 1 ran them before the fix.

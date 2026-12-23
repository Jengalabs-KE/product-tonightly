Round: 1
Findings: 6
Blockers: 0
Majors: 1
Minors: 5
Tests: pass (one test and one type check in `tests/` fail the same way on `main` without this branch)
Verdict: not ready. Fix finding 1 (four small lines and their snapshots), then check again.

# pf35e: the web's New plan is "Simply decide", and guests join and pick

Reviewed: `origin/claude/web-plan-guest-join-pick-qp1gm6` at `7ac029ab5`, merged locally with `origin/main` at `11a3e8cd5` (clean, not pushed). It is not built on pf20.
Reviewer: a fresh session that did not build this.
"Shown" means I made it happen on the local merge with made-up data. "Read" means code only.

## The musts

| Must | Result |
|---|---|
| A new web plan is "Simply decide" unless changed | **Met.** Shown in a browser, from the plain form and from a place page. |
| A guest joins and picks from the link | **Met.** Shown for groups of 3 and 12, in the API and in a browser. |
| "More options" still makes the full vote | **Met.** Shown. |
| Guests join and vote safely | **Met.** Shown in the API: a guest's pass works on its own plan only; a place that is not on the plan is refused; no pick is taken after the lock; a guest or friend cannot add a place; a plan that needs approval refuses the join. |
| Nothing private shown | **Met.** Shown: the link alone gives no names and no counts. A guest who has not picked sees no counts. Names show only to a guest who is in. The branch changes no server code. |
| What friends are told is true | **Not met** (finding 1). |

## Findings

1. [major] `apps/web/src/consumer/plan/PlanSections.tsx:42`, `PlanHome.tsx` ("Your plan is ready"), `Pitches.tsx` (the counter and the empty state), `kit.tsx:306`. **On a default plan, friends are told to do things the plan refuses.** The words were on `main`, but there they were true for every plan the web made. This branch makes them wrong for every new web plan unless the organiser picks the full vote. Shown in a browser:
   - The WhatsApp message says "Pitch a spot and vote". The friend opens it and reads "Wanjiru picks the places on this plan." There is no vote either.
   - A signed-in friend sees "No pitches left. Everyone gets 0. Make it count."
   - With no place yet, that friend's main blue button is "Pitch a spot". It opens a search where every "Pitch" button is switched off, with no reason given.
   - The organiser reads "Share the link so the crew can pitch and vote", and "Everyone gets 3", which is true only for them.

   The hand-over lists some of the page's voting words as a known limit. It does not list the WhatsApp message, the counter or the dead-end button.
   - Smallest fix: when `plan.loop?.mode` is "simple", say "Pick the place that works for you" in the message and "pick a place" in the "Your plan is ready" line. Show the counter only when the person's limit is above 0, and the empty state's button only when they have some left. I tried these four lines: 4 saved page snapshots change (the `plan-note-*` ones; look at them before saving), the other 531 plan tests pass, and no page goes over 300 KB. Also reword "Everyone gets 3" for the organiser, which I did not try, and add a test for the message in each mode.

2. [minor] `apps/web/app/(guest)/_components/guest/GuestApp.tsx:262`. **A guest who opens the link before any place is added sees a question with no answers.** The page says "Which works for you? One tap. You're in, and that's your pick." with nothing under it except "I can't make it". "I'm in" is there, but inside the "Ask Tilly" box. Shown. It was there for phone plans; it is now easy to reach, because the web offers the link before any place is added. In a full vote the same page has a clear "I'm coming".
   - Smallest fix: with no options, show the "Are you coming?" panel, as the page already does when every place has gone, and say the places are on their way.

3. [minor] `apps/web/src/consumer/plan/NewPlan.tsx:233`. **The choice can be hidden.** Pick "Vote together", close "More options", and the form shows "Simply decide" not picked and nothing else picked. Shown. The hand-over says so.
   - Smallest fix: keep the section open while "Vote together" is picked, or name the choice in the "More options" line.

4. [minor] `PlanHeader.tsx` ("Votes close in", the "Vote" step), `Decided.tsx` ("people have voted", "voting time"), `PlanSections.tsx` ("They vote from the link", "Remind them to vote", "When voting closes"), and `NewPlan.tsx:221`. **The rest of the page still talks of voting.** The meaning is close enough to follow, so this is minor. Mostly in the hand-over.
   - Smallest fix: one small task that uses "pick" in Simply decide, as the guest page already does.

5. [minor] `apps/web/src/consumer/plan/NewPlan.tsx:215-228`. **The form shows more than the product document allows.** `docs/product/04-group-decision.md` says Simple mode leaves out the deadline field. The earlier audit also puts join approval under "More options". Both still show for every plan. Read.
   - Smallest fix: move both under "More options", or ask Nilay if he wants them kept in view.

6. [minor] `tests/journey/faults.journey.ts:131` and `_tests/selectors.test.tsx:222`. **The F8 case proves less than its name.** It passes if either "Simply decide" or "More options" is on the page. The unit test reads the source text for the default. The group journeys do cover it, since they pick nothing and then use the pick buttons.
   - Smallest fix: in the F8 case, check that "Simply decide" is pressed and that the made plan's mode is "simple".

## Not from this branch, for the orchestrator

- **The phone still starts on "Vote together"** (`apps/mobile/src/features/plan/screens/NewPlan.tsx:105`). Decision 36 says Simply decide is the default for every new plan. The web and the phone now differ. The builder is right that the phone's lines ("when all have voted", "a strong pick and a second best") may want a fix too.
- `pf27fix.test.tsx` fails now and then. It failed once in a full run here, then passed alone and in a second full run. On `main` alone it failed 2 cases in one run.
- `tests/unit/visible-name.test.ts` fails on `main`: six storage keys and lock names still hold the old name. None is on screen.
- The `tests` type check fails on `main` with the same 5 errors, all in `services/agents`.
- `scripts/db-start.sh` stops on this container's newer Docker when its network does not exist yet. I made the network by hand first.

## Tests run on the local merge

| What | Result |
|---|---|
| API, every test, in three parts with a database each | 139 files passed; 1739 passed, 10 expected fail |
| Web, every test | 147 files passed; 2255 passed (second run; the first had 1 failure, the unsteady test above) |
| Web first-screen check | 63 measured, 0 over 300.0 KB; biggest `/me` at 298.0 KB |
| `tests` package | 25 files passed, 1 failed; 393 passed, 1 failed (fails on `main` too), 4 expected fail, 48 todo |
| Journey, whole folder | 16 of 16, plus my own probe (not committed) |
| Browser `f04-group-plan` (desktop) | 7 passed |
| Browser guest pages, phone and desktop, with `kept-plans` | 64 passed |
| Type checks | web and API clean; `tests` 5 errors, same as `main` |
| Lint | web, API and `tests` clean |

Not run: the other consumer browser files (`f02`, `f03`, `lowend`, `weight`), which this branch does not touch, and a real phone.

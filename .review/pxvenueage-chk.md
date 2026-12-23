Round: 1
Findings: 5
Blockers: 0
Majors: 1 (the order of landing, and one test and one note that still carry the old rule)
Minors: 4 (3 in this branch, 1 old)
Tests: fail (1 old evening test, the same on plain main; everything else passes)

Checked: `origin/claude/venue-age-limit-enforcement-2wu6qb` at `ff0b403e2`, merged locally with `origin/main` at **`ce15cfbc15dbe0c4f4889925a77819d54b07d83b`**. No conflict. The merge was not pushed.
Reviewer: a session that did not write the code. Made-up data on throwaway local databases only. No product code was changed.
"Seen" means I ran it through the server. "Read" means from the code only.

**The rule itself is right. Do not land it before pxanyage.** Land pxanyage first, then this branch with the small fix in finding 1.

## Is pxanyage on main, and do the two agree?

- **pxanyage is not on main.** It is finished on `origin/claude/age-verification-storage-cw5p35` at `01355a87e`. Its decision 58 (nobody is asked their age, a missing answer blocks nothing) is on that branch only.
- **The code of the two agrees.** I put main, pxanyage and this branch together locally. This branch then does only the two things it should: it sets the label, and it decides what someone who said they are under 18 is offered.
- **pxanyage needs this branch.** It shows the venue's limit on the label but does not use it in the plan rule. Without this branch, a plan with someone under 18 could still pick an event at an 18+ venue (read).
- **This branch alone, on today's main, does not agree.** See finding 1.

Seen, for an event with no age limit of its own:

| Case | This branch on main | With pxanyage as well |
|---|---|---|
| 18+ venue, nobody said anything, pick | **Refused** | Allowed |
| 21+ venue, nobody said anything, pick | **Refused** | Allowed |
| Limit on the plan option (18+ venue, 21+ venue) | Not sent | 18, 21 |
| A friend said they are under 18 | Refused | Refused, "doesn't fit everyone's needs" |
| The organiser said they are under 18 | Refused, old words | Refused, and only they are told why |
| What the group reads on the option | "doesn't fit everyone's needs" | The same |
| Event page, signed in and signed out | 18 | 18 |
| Plan already locked, venue becomes 18+, then someone under 18 joins | Stays locked | Stays locked |

## Findings

1. **[major] Landed on its own, this makes a missing age answer block more plans.** `apps/api/src/modules/plans/engine.ts:448`
   - Seen: on today's main, two people who said nothing about their age can no longer pick an event at an 18+ venue. Today they can. Decision 58 says a missing answer never blocks a pick.
   - One of its tests then fails: "the person who did not say they are 18 is told so, in the warning and at the pick" (`apps/api/test/contract/plans-event-venue-age.test.ts`). It expects "you haven't told us you're 18 or older". pxanyage's words are "you told us you're under 18".
   - `STATUS.md` and the hand-over say everyone in the plan "needs to have said they are 18". That is the old rule.
   - Fix: land pxanyage first. Then, on this branch, change that test to the new words, have the test people say "I'm under 18" in the new way, and add a case where nobody said anything and the pick works. No test covers that case now. Correct the `STATUS.md` line. The product code needs no change.
2. [minor] The event page can show a weaker limit than the venue's. `apps/api/src/modules/places/routes.ts:180`. Seen: when an 18+ venue is hidden, the page of its event still opens and shows no age. The risk is small, because such an event cannot be added to a plan (seen: "That place or event isn't listed."). The hand-over names this limit.
3. [minor] The comments and test names speak of a "missing answer". After pxanyage they are wrong. Fix them with finding 1.
4. [minor] Commit `ee88c297f` holds `apps/api/node_modules` links and a database log. The next commit takes them out. The log has no secrets (searched for key, password and token words: none). Land as one squashed commit, as the hand-over says.
5. [minor, old] A thing to do at an 18+ venue, with no limit of its own, gets no label and is offered to someone under 18. `apps/api/src/modules/plans/engine.ts:461`. Read, not run. pxanyage does not close it. Decision 7 names events only, so it needs a yes from Nilay. The hand-over asks for the same.

## What holds

- The limit can only get stricter. A missing one is skipped, and "all ages" (0) never lowers 18. Seen for all 8 pairs in the new tests.
- The pick, the vote result, the change of place, the warning and the late-joiner check all read this one value. Read.
- Search, feeds, Ask and alerts already took the stricter of the two. Read.
- Nobody is told whose answer ruled a place out. Seen.
- The new tests catch the fault: with main's code put back, 6 of 11 fail.

## For the landing of pxanyage (not this branch)

Main moved to `ce15cfbc1` (pxclosed) after pxanyage last took main in. Merging the two now:

- Conflicts in `apps/api/src/modules/guests/routes.ts`, `plans/loop.ts` and `plans/routes.ts`. Both sides must be kept: "closed" words from main, the age label and the under-18 words from pxanyage.
- One test from main then fails: `plans-closed-place.test.ts`, "a person's need is never named". It uses a missing age as the hidden need. It needs a person who said they are under 18.

This branch adds only a `STATUS.md` conflict to that.

## Tests

On the merge with `ce15cfbc1`. The API is the only package this branch changes.

```
API, full suite, part 1 of 3   Test Files  50 passed (50)              Tests  616 passed | 1 expected fail (617)
API, full suite, part 2 of 3   Test Files  1 failed | 49 passed (50)   Tests  1 failed | 635 passed | 9 expected fail (645)
API, full suite, part 3 of 3   Test Files  49 passed (49)              Tests  674 passed (674)

API modules, each with its own settings
advisory           Tests  39 passed (39)
ask                Tests  124 passed (124)
consents           Tests  31 passed (31)
editorial          Tests  6 passed (6)
freshness          Tests  20 passed (20)
seen               Tests  20 passed (20)
takes              Tests  143 passed (143)
whatsapp           Tests  82 passed (82)
whatsapp offline   Tests  29 passed (29)

huddle engine      Test Files  20 passed (20)   Tests  273 passed (273)
```

- **The one failure is old:** `plans-late-close.test.ts`, "a vote that lands before the worker's lock look does not put it off". It failed 2 of 2 times with main's own code and 2 of 2 times with this branch, at about 22:50 in Nairobi. `STATUS.md` already says tests in this file fail in the evening.
- Type checks: API clean, huddle engine clean. Lint of the three changed code files: clean.
- Main, pxanyage and this branch together: type check of the API clean. The four age and closed-place test files: `Tests  2 failed | 40 passed (42)`. The two are named above, one in finding 1 and one under pxanyage. The full suite was not run on this three-way merge.
- Not run: web and phone tests, as no code changed there.

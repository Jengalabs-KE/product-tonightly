# @tonightly/huddle-engine

## Summary

The huddle engine decides a group plan fairly. It is a pure TypeScript package with no app, network or database code. The mobile app, the web app and the concierge (Tilly) all call it.

It covers the whole decision in `docs/product/04-group-decision.md`: finding the time that works for most people, pitch limits, hard filters (diet, faith, allergies, budget, hours, capacity, age), the scoring formula with every part exposed, the veto rule, tie-breaks, fairness memory, deadline, quorum and auto-lock, and re-planning when the winner is full.

- `pnpm test`: 169 tests pass: 98 for v1 (including 9 property tests and 18 review regressions) and 71 for v2 (`test/v2/`).
- `pnpm typecheck`: clean.
- It stands alone (own `package.json`, `tsconfig.json`, vitest), so it can move into the monorepo as it is.

## Engine v2 (G1, B50): the group loop of 2 Dec

v2 follows the G0 spec: `docs/product/04-group-decision.md` (G0, 2 Dec) and `plan/12` sections 1.0 to 1.9. It lives in `src/v2/` and is exported as a namespace: `import { v2 } from "@tonightly/huddle-engine"`. The v1 API below stays as it is, because `apps/api`, `services/whatsapp` and `packages/fixtures` still call it. G3 moves the API over.

| Rule | Function | File |
| --- | --- | --- |
| Every time and wait, by K number (K1 to K24); counts such as the floor of 2 | `K`, `LIMITS`, `k1Cutoff` ... `k24InsideDeskHours` | `src/v2/ktable.ts` (the only file with time values) |
| Simple mode (default): most picks; a tie to the organiser's pick, then the fit score; nobody picked: the first option stands and the organiser is asked | `decideSimple` | `src/v2/decide.ts` |
| "Let Tilly pick": a locked RSVP plan | `conciergePickWhy`, `stateAtShare("rsvp")` | `decide.ts`, `plan.ts` |
| The open vote: step 1 (limits, Can't, keep/remove, floor of 2), most In, fewest Pass, most Maybe, shorter trip, fit score, organiser or a seeded coin flip at K2; the guard | `applyStep1`, `decideOpen` | `decide.ts` |
| Shapes A to D, slots (most people in, a tie to the earlier slot), set-up checks, who may do what | `checkSetup`, `canAct`, `decideSlot`, `decidePlan` | `src/v2/plan.ts` |
| Cutoff K1, prompt at K1, lock at K2 (`deadline` or `default_pick`), K5 and "everyone voted" are prompts only, "Just pick", "Decided in the chat" | `cutoffOf`, `lockStep`, `justPick`, `decidedInChat`, `confirmLeader` | `plan.ts` |
| Venue says no: the next place that passed step 1; re-pick asks until K16; quick re-pick to K18, a tie keeps the current place; helper among reachable members; the head-count rule | `nextAfterDecline`, `repickEligibility`, `canStartQuickRepick`, `quickRepick`, `helperCandidates`, `headCountChange` | `src/v2/repick.ts` |
| Fit score without stand-in votes (a stored Love scores as In) | `V2_FIT_CONFIG` with v1 `scorePlace` (new config flag `standInVote`, default true for v1) | `src/v2/index.ts`, `src/scoring.ts` |

Every decision returns a `why`: a `code` (the step that decided), the counts of the winner and runner-up, and one plain `line` for the decided card, for example "Place B won. 2 of 5 picked it." or "1 In each. Place B won because fewer people passed."

**Choices where the spec is silent**

1. The fit score is an input on each option (`Option.fit`). The caller computes it, for example with v1 `scorePlace` and `V2_FIT_CONFIG`, and marks options that break a profile limit, the hours or the head count with `breaksLimit` (v1 `checkPlace`).
2. Simple mode, a tie with no organiser pick and equal fit scores: the option shown first wins.
3. The guard "while another place is still in": when every place left is guarded, the guard is lifted and the normal steps decide.
4. The shorter-trip step uses only people who are in and gave a start area, and only when 2 or more of them have a travel time for both places.
5. A quick re-pick tie that does not include the current place goes on through the open vote's steps (fewest Pass, most Maybe, ...).
6. Can'ts are applied in the order the first Can't on each place arrived; the floor of 2 counts places not already removed by a limit.
7. K1 for a plan made late the evening before a morning plan: the 20-minute floor after creation applies to every case, not only same-day plans.
8. Shapes B and C: `Plan.tableTime` is the earliest slot, used for K1.

## Status

**Done (brief B03, all 10 scope items)**

| Brief item | Where |
| --- | --- |
| 1. Types: Crew, Member, Plan, Pitch, Vote, Swipe, Constraint, Result | `src/types.ts` |
| 2. Time: overlap, "can't make it" at any point, organiser confirms, booking slots inside the range | `src/time.ts`, `src/plan.ts` |
| 3. Pitches: per-member limit, de-dup, sources, concierge picks, pool cap | `src/pitches.ts` |
| 4. Hard filters: allergies, diet and faith (halal, vegetarian, Jain, vegan and more), budget, hours, capacity, age, "not tonight" | `src/filters.ts` |
| 5. Scoring with every part exposed for "why this won" | `src/scoring.ts`, `src/decide.ts` |
| 6. Fairness: veto, fairness credits (history-aware), tie-breaks, auto-lock, quorum | `src/fairness.ts`, `src/lock.ts` |
| 7. Re-plan when full | `src/replan.ts` |
| 8. Group taste merge | `src/taste.ts` |
| 9. Tests: 98 cases plus property tests | `test/` |
| 10. README with API and worked examples | this file |

**Rules in the spec that were unclear, and the choice made**

1. **Vote words.** The brief and brand say In / Maybe / Pass; the product spec says Love / Yes / Fine / No. The engine uses the spec's four values for scoring and maps the brand words onto them: In = Yes, Maybe = Fine, Pass = No, and Love stays as Love (`fromHuddleWord`, `toHuddleWord`).
2. **Members who have not answered the time question** count as "in" (invited and not declined). Their hard limits apply, they count towards quorum, and they show as "missing" from every time band. This is the safer reading for allergies and keeps nudges useful.
3. **The 2-hour auto-confirm** is measured from plan creation, since the time question is posted when the plan starts.
4. **Quorum with two people.** The spec's edge case says "only one person votes: the plan locks only after the extension". Half of two is one, so the plain rule would let one person decide. With 2 or more members in, quorum also needs at least 2 voters. A plan of one needs one.
5. **"Not confirmed" penalty** (0.1) is applied once per place, not once per unknown need. It covers diet, faith and allergy data. Unknown hours, price or capacity are allowed and listed in `unknowns` but cost nothing, because the spec only names diet data for the penalty.
6. **Freshness.** The brief asks for "freshness and quality"; the spec's formula only has Q. Freshness is a factor inside Q: 1.0 if the place data was checked in the last 30 days, falling to 0.8 at 180 days, and 0.9 if unknown. It is exposed as `parts.freshness`.
7. **Budget comfort (B)** with no private cap: comfort reaches 0.5 at twice the usual spend. With only a cap, the cap is also used as the usual spend. Unknown price gives 0.75.
8. **Reach (R)** with no travel time known for anyone uses 30 minutes. If some members' times are known, the others use the median, as the spec says.
9. **Taste match (T)** is cosine similarity between the member's taste vector and the place's features, mapped to 0..1. An empty profile gives 0.5. A place without explicit features uses its tags.
10. **Group taste merge** is the weighted average the spec names (`07`), plus one guard: if any member has a strong dislike (-0.5 or lower), the merged value is no higher than theirs, so one person's "never" is not averaged away. This can be turned off (`dislikeFloor: undefined`).
11. **"Bottom third" for fairness credit**: the winner is in a member's bottom third when it ranks in the lowest floor(n/3) of the n pooled places by their u. With 1 or 2 places there is no bottom third, so only a No or Fine vote raises the credit.
12. **Tie margin** "within 0.02" includes exactly 0.02. Only the top two places are compared.
13. **Tie-break 5** (suggester's fairness credit): a concierge pick counts as lower than any member.
14. **Coin flip** is seeded from the plan id and the two place ids, so the same plan always gives the same answer and a server retry cannot change the winner.
15. **Pitch limit and late joiners.** The limit is worked out from the current number of members in. If a late joiner pushes the group from 4 to 5, people who already pitched 3 keep them but cannot add more. The organiser can raise the limit to 5 for groups up to 12; over 12 it is always 1.
16. **Pool cap.** A full pool replaces the suggester's own oldest pitch. If they have none in the pool, the pitch is refused (`pool_full`). Concierge picks count towards the 12.
17. **One Love per member.** A newer Love turns the member's older Love into a Yes.
18. **Everyone passes.** If every eligible place is vetoed, the status is `all_vetoed` and nothing wins. The app should offer Tilly's new options.
19. **Re-plan step 2** "booking route likely to succeed" means bookability of 0.7 or more (call, WhatsApp or instant).
20. **Walk-in fallback** returns places with a known queue that pass the hard filters and are not vetoed.
21. **Privacy.** `Constraint.memberIds` and `PlaceScore.members` hold per-person detail for the server. The app must never show them to the group; use `publicText`, `reasons` and `summary`, which name nobody.
22. **Short-notice deadline.** The spec's default deadline (the earlier of window start minus 2 hours, or creation plus 3 hours) is already over for a plan made less than 2 hours before the window, which would extend and lock it at once with no votes. The default deadline is therefore never earlier than 30 minutes after creation (`lock.minOpenMs`), and never later than the window start. An organiser-set `deadline` is used as given.
23. **Missing member profiles.** An in member whose profile is not passed to `decide` cannot have their allergies or diet checked. They still count for group size (capacity), every place gets a "needs not confirmed for everyone" flag (with the 0.1 "not confirmed" penalty), and their ids are listed in `Result.missingProfileIds`. The caller should load the profile or ask the organiser to confirm before booking.
24. **Messy data.** Diets, allergens, "not tonight" items and the place's diet, allergen and tag keys are matched after trimming, lower-casing and turning spaces and hyphens into `_` ("Tree nut" matches `tree_nut`). If the same allergen or diet appears twice on a place with different answers, "not safe" wins. Opening ranges that touch or overlap are joined first, so a place open 6pm–midnight and midnight–2am is open for a 10pm–1am window. Non-finite numbers (NaN, Infinity) and negative travel are treated as unknown; unknown vote values are ignored.

**Not in this package (by design)**: storage, notifications, travel-time look-ups, place data, booking calls and the quick re-vote timer. The caller supplies travel minutes and place facts, and acts on the results.

## Install and run

```bash
cd packages/huddle-engine
```

```bash
pnpm install   # from the repo root
```

```bash
pnpm --filter @tonightly/huddle-engine test
```

```bash
pnpm --filter @tonightly/huddle-engine typecheck
```

`pnpm build` writes ES modules and type declarations to `dist/`.

## How a plan flows through the engine

```
create plan ─► answerTime / cantMakeIt ─► timeOptions ─► confirmWindow (or autoConfirmWindow after 2h)
          ─► addPitch (limit, de-dup, cap, private warning)
          ─► votes (Love / Yes / Fine / No, or swipes)
          ─► lockStatus at each tick: open │ extend │ lock │ lock_needs_confirm
          ─► decide ─► winner, ranking, reasons, summary, tie
          ─► updateCredits (fairness memory for the crew)
          ─► if full: replan ─► other time │ runner-up │ quick re-vote │ walk-in
```

Every function is pure: it takes data and returns new data. Nothing is changed in place.

## API

All times are epoch milliseconds. Money is a number in the local currency. Travel is in minutes.

### Plan and membership (`src/plan.ts`)

| Function | What it does |
| --- | --- |
| `inMemberIds(plan)` | Members who are in (not "can't make it"). |
| `answerTime(plan, memberId, answer)` | Record "works", "custom" ranges or "cant". |
| `cantMakeIt(plan, memberId, at)` | Available at any stage. Their pitches and votes stop counting. |
| `rejoin(plan, memberId, answer?)` | Back in, default "works for me". |
| `joinPlan(plan, memberId)` | Late joiner. Max 40 people. |
| `handOverOrganiser(plan, by, to)` | Organiser hands the role over. |
| `organiserLeaves(plan, members, at)` | Role passes to the member who joined first. |

### Time (`src/time.ts`)

| Function | What it does |
| --- | --- |
| `mergeRanges(ranges)`, `openFor(opening, range)` | Join touching or overlapping ranges; check a place is open for a whole range. |
| `timeOptions(plan)` | Bands best first: most people, then longest, then earliest. Each lists `available` and `missing`. Bands under 60 minutes only if nothing longer exists. |
| `confirmWindow(plan, by, range)` | Organiser only. Sets `agreedWindow`. |
| `autoConfirmWindow(plan, now)` | After 2 hours without a confirm, takes the best band. |
| `activeWindow(plan)` | Agreed window, or the suggested one. |
| `bookingSlots(range, occasion, opening?)` | Start times every 30 minutes where the typical stay (90 minutes for dinner) fits in the range and opening hours. |

### Pitches (`src/pitches.ts`)

| Function | What it does |
| --- | --- |
| `pitchLimit(groupSize, override?)` | 3 up to 4 people, 2 for 5–8, 1 for 9+. Organiser can raise to 5 (not over 12 people). |
| `addPitch(pool, pitch, { plan, check? })` | Returns `{ ok: true, pool, replaced?, warning? }` or `{ ok: false, reason }`. Reasons: `limit_reached`, `duplicate`, `pool_full`, `cant_make_it`, `not_in_plan`, `concierge_off`, `concierge_limit`, `bad_source`. `warning` is private to the suggester. |
| `pitchesLeft(pool, plan, memberId)` | For "2 of 3 suggestions left". |
| `removePitch(pool, pitchId, by)` | Only the suggester. |
| `activePitches`, `pooledPlaceIds`, `pitchersByPlace` | Helpers. |

Sources: `search`, `feed`, `favourites`, `right_now`, `collection`, `events`, `link`, `concierge`.

### Votes (`src/votes.ts`)

| Function | What it does |
| --- | --- |
| `fromHuddleWord("in")` | `"yes"`. Also `maybe` → `fine`, `pass` → `no`, `love` → `love`. |
| `swipeToVote(swipe)` | right Yes, left No, up Love, tap Fine. |
| `countedVotes(votes, plan, placeIds)` | Latest vote per member and place; one Love per member; ignores the concierge, members who are out, and places not in the pool. |

### Hard filters (`src/filters.ts`)

`checkPlace(place, { members, window, groupSize? })` returns `{ eligible, failures, unknowns }`. Each `Constraint` has `kind` (`hours`, `diet`, `allergy`, `not_tonight`, `budget`, `capacity`, `age`), `status` (`fail` or `unknown`), `detail`, `memberIds` (server only) and `publicText` (safe to show).

`explainBlockers(results)` says, without names, which limits rule out every place, and what to loosen.

`dietSupport(place, diet)` reads what other answers imply: vegan, Jain or Hindu vegetarian options mean vegetarian options; halal or kosher means pork-free; "no vegetarian options" rules out vegan, Jain and Hindu vegetarian.

### Taste (`src/taste.ts`)

| Function | What it does |
| --- | --- |
| `mergeTaste(members, { weights?, dislikeFloor? })` | Group taste vector: weighted average, strong dislikes kept. |
| `tasteMatch(taste, features)` | 0..1. |
| `placeFeatures(place)` | Explicit features, or tags as features. |

### Scoring (`src/scoring.ts`)

Per member: `u = 0.50 V + 0.20 T + 0.15 R + 0.15 B`.

Per place: `S = 0.45 mean u (weighted by 1 + fairness credit) + 0.25 min u + 0.10 travel fairness + 0.10 Q + 0.10 A − penalties`.

`scorePlace(place, ctx)` returns a `PlaceScore` with every part: `parts.meanU`, `minU`, `fairnessTravel`, `quality`, `freshness`, `bookability`, `penalties` (`extraNos`, `unconfirmedData`, `repeatWinner`), `weighted` (each part times its weight) and `total`. `members` holds V, T, R, B, u and travel for each person. `votes` holds totals.

Helpers: `reach`, `budgetComfort`, `qualityScore`, `freshness`.

### Deciding (`src/decide.ts`)

`decide(input)` where `input` is `{ plan, members, places, pitches, votes, now, credits?, config?, slot?, groupSize?, lockedWithoutQuorum? }`.

Returns a `Result`:

| Field | Meaning |
| --- | --- |
| `status` | `decided`, `no_members`, `no_pitches`, `no_eligible`, `all_vetoed`. |
| `winner` | The winning `PlaceScore`. |
| `ranking` | Places that can win (best first), then vetoed places, then places failing hard filters (flagged, at the bottom). |
| `reasons` | Top two reasons in words, never numbers. |
| `summary` | One sentence for the decided screen. |
| `tie` | Which tie-break decided, and the coin-flip message if it came to that. |
| `blockers`, `help` | When nothing could win. |
| `needsOrganiserConfirm` | True after a lock without quorum. |
| `missingProfileIds` | In members whose profile was not passed in (server only, see choice 23). |

Also: `pickOther(result, plan, by)` (organiser's one tap after a coin flip), `nextBest(result, exclude, n)`, `scoreAll(input)`.

### Fairness (`src/fairness.ts`)

| Function | What it does |
| --- | --- |
| `updateCredits(credits, result)` | After a lock: Love on the winner resets to 0; No, Fine or winner in your bottom third adds 0.05; capped at 0.2. Store per crew. Never show the number. |
| `breakTie(a, b, credits, seed)` | Higher min u, fewer No votes, shorter longest travel, higher bookability, suggester's fairness credit, then a seeded coin flip. |

Veto: a place where more than a third of members in said No cannot win. This is applied inside `scorePlace` (`vetoed`, `canWin`).

### Deadline and lock (`src/lock.ts`)

| Function | What it does |
| --- | --- |
| `defaultDeadline(plan)` | Earlier of 2 hours before the window starts, or 3 hours after creation; never less than 30 minutes after creation unless the window starts sooner (choice 22). |
| `effectiveDeadline(plan)` | Organiser's deadline or the default, plus 30 minutes if extended. |
| `turnout(plan, pool, votes)` | Quorum: at least half of members in voted on 3 places (or all if fewer); at least 2 voters when 2 or more are in. |
| `lockStatus(plan, pool, votes, now)` | `open` (with `canLockEarly`), `lock` (`all_voted`, `deadline_quorum`), `extend` (once, 30 minutes), or `lock_needs_confirm`. |
| `extendDeadline(plan)` | Uses the one extension. |
| `lockEarly(plan, by, pool, votes)` | Organiser only, with quorum. |
| `nudgeTimes(plan)` | 50% and 85% of the way to the deadline. |
| `whoToNudge(plan, pool, votes)` | Each member in, with what they still owe: `answer_time`, `pitch`, `vote`. |

### Re-plan (`src/replan.ts`)

`replan({ decision, result, fullPlaceId, venueOfferedTimes?, similarPlaces? })` returns, in the spec's order:

1. `other_time`: times the venue offered inside the window.
2. `runner_up`: scored at least 85% of the winner and bookability 0.7 or more.
3. `quick_revote`: up to 3 similar places scored for the same group (same needs, window and credits; no votes yet), for a 10-minute Yes/No re-vote.
4. `walk_in`: places with a known queue that pass the hard filters.

`resolveQuickRevote(options, answers)` picks the most Yes, then fewest No, then score. With no answers it returns the top option and `needsOrganiserTap: true`.

### Config (`src/config.ts`)

Every weight and threshold lives in `DEFAULT_CONFIG`. Weights are settings per city and occasion:

```ts
import { configFor, decide } from "@tonightly/huddle-engine";

const table = {
  "*": {},
  nairobi: { reachMinutes: 75 },              // Nairobi traffic: an hour is not "far"
  "nairobi:lunch": { member: { reach: 0.3, budget: 0 } }, // weekday lunch: travel matters more
};
const config = configFor(table, plan.city, plan.occasion);
const result = decide({ ...input, config });
```

Keys go from general to specific: `"*"`, `"city"`, `"*:occasion"`, `"city:occasion"`.

## Worked examples

All names and places below are made up. The full example is in `test/readme-helpers.ts` and is checked by `test/readme-example.test.ts`.

### 1. Friday dinner for three

Amani (budget cap KES 2,500), Brian (halal) and Chebet (vegetarian, peanut allergy). Window 7:30–10pm.

| Place | Price | Facts | Votes |
| --- | --- | --- | --- |
| Kilimani Rooftop | 1,800 | halal, vegetarian, peanut-safe, WhatsApp booking, 4.4 from 30 reviews | Amani Love, Brian Yes, Chebet Yes |
| Ngong Road Grill | 1,200 | halal, **no vegetarian** | Amani Yes, Brian Love |
| Sushi Bar | 3,500 | halal, vegetarian, peanut-safe | Brian Yes |

```ts
import { decide } from "@tonightly/huddle-engine";

const result = decide({ plan, members, places, pitches, votes, now });
```

Result:

- `status`: `decided`, winner **Kilimani Rooftop**, score 0.7718.
- `reasons`: `["Most liked", "nobody said no"]`.
- `summary`: "Kilimani Rooftop won. 3 of 3 said yes, nobody said no, and everyone can get there in under 35 minutes."
- Ngong Road Grill scored 0.7025 but cannot win: "no vegetarian options". It sits at the bottom, flagged.
- Sushi Bar cannot win: "over someone's budget" (3,500 is more than 2,500 plus 10%). Nobody is named.

The winner's parts, for a "why this won" view:

| Part | Value | Weighted |
| --- | --- | --- |
| mean u | 0.811 | 0.365 |
| min u | 0.725 | 0.181 |
| travel fairness | 0.556 | 0.056 |
| quality (fresh) | 0.850 | 0.085 |
| bookability (WhatsApp) | 0.850 | 0.085 |
| penalties | 0 | 0 |
| **total** | | **0.7718** |

### 2. Finding the time

Brian answers "Suggest a different time": 8:30–11pm. Amani and Chebet said "Works for me" (7:30–10pm).

```ts
import { answerTime, timeOptions, confirmWindow } from "@tonightly/huddle-engine";

let p = answerTime(plan, "brian", { kind: "custom", ranges: [{ start: t2030, end: t2300 }] });
const [best] = timeOptions(p);
// best.range = 8:30–10pm, best.available = all three, best.missing = []
p = confirmWindow(p, p.organiserId, best.range);
```

The other bands are 7:30–8:30pm (Brian missing) and 10–11pm (only Brian).

### 3. Pitching

```ts
import { addPitch, checkPlace } from "@tonightly/huddle-engine";

const r = addPitch(pool, { id, placeId: "grill", by: "amani", source: "favourites", at: now }, {
  plan,
  check: (placeId) => checkPlace(placeById[placeId], { members: inMembers, window }),
});
if (r.ok && r.warning) {
  // Show to Amani only: "This place may not work for someone in the group: it doesn't fit everyone's needs. Keep it or swap it?"
  // A limit of Amani's own is named to them ("it's over your budget"). Anyone else's only adds "it doesn't fit everyone's needs".
}
```

### 4. Each tick of the plan

```ts
import { lockStatus, extendDeadline, decide, updateCredits } from "@tonightly/huddle-engine";

const s = lockStatus(plan, pool, votes, now);
switch (s.action) {
  case "open":   /* keep going; show "Lock now" if s.canLockEarly */ break;
  case "extend": plan = extendDeadline(plan); /* nudge everyone */ break;
  case "lock":
  case "lock_needs_confirm": {
    const result = decide({ plan, members, places, pitches: pool, votes, now, credits,
                            lockedWithoutQuorum: s.action === "lock_needs_confirm" });
    credits = updateCredits(credits, result); // save per crew
  }
}
```

### 5. The winner is full

```ts
import { replan } from "@tonightly/huddle-engine";

const next = replan({ decision: input, result, fullPlaceId: result.winner.placeId, similarPlaces });
// next.kind: "other_time" | "runner_up" | "quick_revote" | "walk_in"
```

## Tests

| File | Covers |
| --- | --- |
| `test/time.test.ts` | Overlap, missing members, short bands, can't make it, rejoin, unanswered members, organiser confirm, 2-hour auto-confirm, booking slots, late joiner, 40-person cap, organiser hand-over. |
| `test/pitches.test.ts` | Limits by group size, organiser raise, counter, limit reached, de-dup, can't make it, concierge picks and switch, pool cap replacement, private warning, removal. |
| `test/filters-scoring.test.ts` | Hours, diets and their implications, allergens, budget margin, capacity, age, "not tonight", blocker help, vote words and swipes, one Love rule, taste match and merge, score parts, median travel, penalties, veto. |
| `test/decide.test.ts` | Winner and reasons, one member, everyone passes, all allergic, no pitches, no members, deadline with no votes, hard limits beat Loves, min-u fairness, veto edge, can't make it, late joiner, organiser weight, variety, ties (coin flip, pick the other, every tie-break step), fairness credits, config per city and occasion, next best. |
| `test/lock-replan.test.ts` | Default deadline, lock when all voted, lock early, quorum, extension then confirm, one voter in two, nudges, every re-plan step, quick re-vote. |
| `test/properties.test.ts` | Property tests over random groups: veto never ignored, hard limits never broken, order and organiser do not matter, raising your vote never hurts the winner, all parts in 0..1, same input same answer, credits stay in 0..0.2, a member who keeps losing a close call gets a win, merged taste stays inside members' range. |
| `test/readme-example.test.ts` | The worked example above. |
| `test/review-fixes.test.ts` | Regression tests from the code review: allergy, diet and tag matching with messy keys, missing and duplicate profiles, opening hours across midnight, short-notice deadlines, NaN and bad values, frozen inputs. |

Test data is made up. No real people, phone numbers or locations.

## Review notes

Code review on 29 Nov 2026 against `docs/product/04-group-decision.md`, the B03 brief and the 2020 group flow.

**Fixed (each with a failing test first, in `test/review-fixes.test.ts`)**

1. Major, safety: allergies, diets and "not tonight" items were matched as exact strings, so `"Peanut"` against a place marked `peanut: false` was treated as unknown and the place could win with only a 0.1 penalty. Keys are now normalised on both sides (choice 24).
2. Major, safety: an in member with no profile passed to `decide` was dropped silently, so their allergies were never checked and the group size for capacity was too small. Now flagged and reported (choice 23). Duplicate profiles are counted once.
3. Major: opening hours split at midnight (or into touching ranges) failed the "open for the whole window" filter, wrongly excluding late-night places. Ranges are joined first, in the filter and in `bookingSlots`.
4. Major: for plans made less than 2 hours before the window, the default deadline was before the plan was created, so `lockStatus` extended and then locked straight away with no votes. Fixed with a 30-minute floor (choice 22). One old test that asserted the past deadline was changed.
5. Major: bad numbers from clients (an unknown vote word such as `"in"`, NaN taste weights, prices, ratings, counts or last-checked times, an unknown bookability value) produced NaN scores, which break sorting and could let a NaN place win. NaN prices also passed the budget filter. All now treated as unknown; negative travel no longer pushes travel fairness above 1; a NaN pitch-limit override no longer removes the limit.

**Minor, not fixed (for a later pass)**

1. Unknown allergen data is allowed (as the spec says) with a flag and a 0.1 penalty. For severe allergies the product may want "unknown" to count as a fail; worth a product decision before launch.
2. `summaryFor` and the "fair travel for all" reason use the 30-minute default when no travel time is known, so "everyone can get there in under 35 minutes" can be said without data. Similarly "fits everyone's budget" is said when nobody set a budget.
3. The fairness "bottom third" counts every pooled place, including ones that fail hard filters or are vetoed. Counting only places that could win may be closer to the intent.
4. `replan` uses the original `result.ranking` for the runner-up. If someone joined or left after the lock, call `decide` again first so the runner-up is re-filtered for the current group.
5. `replan` step 1 accepts any venue-offered time inside the window, even if the stay would run past the window end.
6. `resolveQuickRevote` takes the last answer in array order, not by time.
7. Pitches from a member who said "can't make it" stay in the stored pool and come back if they rejoin, which can take the active pool past the 12 cap.
8. `turnout` counts votes on pitched places that have no place data, which `decide` then skips.
9. A vote from an in member whose profile is missing is not scored and does not count towards the veto (the veto share uses members with profiles). Choice 23 flags the case; loading the profile fixes it.
10. Members are scored in input order; floating-point sums can differ by input order in the last digits. Scores are rounded to 4 decimals, so this only matters exactly at a rounding or tie-margin boundary.
11. `explainBlockers` orders limits with the same count by first appearance, so the help text can depend on place order.
12. Booking slots start at the window start (for example 7:37pm), not on the half hour.
13. Time is epoch milliseconds throughout; the engine never needs local dates. Africa/Nairobi has no daylight saving, but callers must still convert local times with the right offset (UTC+3) before calling.
14. Config values are not validated: `reachMinutes: 0` would give NaN for reach.

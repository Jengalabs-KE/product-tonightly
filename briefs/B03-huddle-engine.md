# B03: Huddle engine (group decision logic)

Runs in a Claude cloud session, branch `claude/tonightly-huddle-engine`. Model: Opus. Read `CLAUDE.md`, `docs/product/04-group-decision.md`, `05-feeds-and-ranking.md` (group taste merge), `03-feature-catalogue.md` and `knowledge/respia-2020/A-product-record.md` (the founder's original group flow, which must be kept).

## Goal

A pure TypeScript package with no app or database code that decides a group Plan fairly. The mobile app, web app and the concierge all call it.

## Scope (work only inside `packages/huddle-engine/`; it must stand alone with its own `package.json`, `tsconfig.json` and vitest, so it can be added to the monorepo later)

1. Types: Crew, Member (diet, allergies, budget, start location, taste vector), Plan (occasion, date, time range per member, deadline), Pitch (with per-member limit), Vote (In / Maybe / Pass), Swipe, Constraint, Result.
2. Time: intersect members' time ranges; "can't make it" at any point; the organiser confirms; booking window inside the agreed range.
3. Pitches: per-member limit, de-dup, sources (feed, favourites, Right Now, concierge suggestions).
4. Hard filters: allergies and diet (halal, vegetarian, Jain, vegan, allergens), budget per head, opening hours, capacity, age limit.
5. Scoring as specified in `04-group-decision.md` (votes, merged group taste, travel-time fairness across start points, price fit, freshness and quality). Expose each part of the score so the app can explain "why this won".
6. Fairness: nobody's veto ignored, no member always losing (history-aware option), tie-breaks, auto-lock at the deadline, minimum turnout rule.
7. Re-plan: when the winner is full, return the next best options for the same group.
8. Group taste merge from member taste vectors.
9. Tests: at least 40 cases, including edge cases (one member, everyone passes, all allergic, ties, late joiner, deadline with no votes), plus property tests for fairness.
10. `README.md` with the API and worked examples.

## Done means

`npm test` passes; type-check clean; README written; `STATUS.md` note at the top of the package README listing what is done and any rule in the spec that was unclear (with the choice made). Commit after each step and push `claude/tonightly-huddle-engine`. Never push `main`. No mention of Claude in code, comments or commits.

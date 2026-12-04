Status: finished
Model and effort I ran as: sonnet, medium
What I did: Rewrote lines 54 to 57 of the Explore spec so a bar category matches a bar once (as the thing to do when live, else as the place), the thing to do carries its place's category, and `kinds: [place]` leaves out only bars with a live thing to do.
Ask 7 now sends `kinds: [activity, place]`. Rewrote the bar test cases (failed first, passes now).
Files changed: docs/product/20-explore-and-things-to-do.md, tests/unit/explore-spec-bars.test.ts, .handover/pexspec-fix2b.md
Wiring files touched: none
Tests run and result:
- `pnpm exec tsc --noEmit` in tests/: pass (no output).
- `pnpm exec eslint unit/explore-spec-bars.test.ts`: pass (no output).
- `pnpm exec vitest run unit/explore-spec-bars.test.ts` on the OLD spec (new test, before the spec fix): FAIL, full output:

```
 RUN  v5.1.2 /home/user/product-tonightly/tests

 ❯ unit/explore-spec-bars.test.ts (7 tests | 5 failed) 12ms
   ❯ explore spec: bars and clubs (7)
     × a bar with no live thing to do is returned by a bar category as a place, even with kinds: [place] 6ms
     × a bar with a live thing to do is returned once, as the thing to do 1ms
     × kinds: [place] leaves out only bars that have a live thing to do 1ms
     × rooftop_bar narrows to rooftops because the thing to do carries its place's category 1ms
     × Ask 3 and Ask 7 follow the rules 1ms

⎯⎯⎯⎯⎯⎯⎯ Failed Tests 5 ⎯⎯⎯⎯⎯⎯⎯

 FAIL  ... > a bar with no live thing to do is returned by a bar category as a place, even with kinds: [place]
AssertionError: expected '- `categories`: the place categories …' not to contain 'never match the place'
Received: "- `categories`: the place categories `drinks-bars`, `drinks-rooftops` and `nightlife-clubs` (and the Explore name `rooftop_bar`) match the `Bars and clubs` thing to do. They never match the place, so a bar is never returned twice."
 ❯ unit/explore-spec-bars.test.ts:23:25

 FAIL  ... > a bar with a live thing to do is returned once, as the thing to do
AssertionError: expected '- `categories`: the place categories …' to match /once/
 ❯ unit/explore-spec-bars.test.ts:29:21

 FAIL  ... > kinds: [place] leaves out only bars that have a live thing to do
AssertionError: expected '- `kinds: [place]` never returns a ba…' to match /leaves out only bars that have a live/
Received: "- `kinds: [place]` never returns a bar that has a live `Bars and clubs` thing to do. It leaves it out. Ask for `kinds: [activity]` to get bars and clubs."
 ❯ unit/explore-spec-bars.test.ts:35:23

 FAIL  ... > rooftop_bar narrows to rooftops because the thing to do carries its place's category
AssertionError: expected '- `categories`: the place categories …' to match /carries its place's category/
 ❯ unit/explore-spec-bars.test.ts:41:21

 FAIL  ... > Ask 3 and Ask 7 follow the rules
AssertionError: expected '- **Request:** `window: tonight`, `ki…' to contain 'kinds: [activity, place]'
Received: "- **Request:** `window: tonight`, `kinds: [activity]`, `categories: [rooftop_bar]`, `where: near_me`, `for: me`."
 ❯ unit/explore-spec-bars.test.ts:57:21

 Test Files  1 failed (1)
      Tests  5 failed | 2 passed (7)
```
(Long source-snippet lines of the vitest output are trimmed; assertion lines and counts are as printed.)
- `pnpm exec vitest run unit/explore-spec-bars.test.ts` on the NEW spec: PASS, full output:

```
 RUN  v5.1.2 /home/user/product-tonightly/tests
 Test Files  1 passed (1)
      Tests  7 passed (7)
   Start at  10:36:10
   Duration  162ms (import 42%, tests 25%, transform 23%, worker 11%)
```
Self-check against the brief:
- Bar with no live thing to do returned by a bar category as a place, including `kinds: [place]`: lines 55 and 56 say so; test case 1.
- Bar with a live thing to do returned once, as the thing to do: line 56 and 57; test case 2.
- `kinds: [place]` leaves out only bars with a live thing to do: line 55; test case 3.
- `rooftop_bar` / `drinks-rooftops` narrows to rooftops because the thing to do carries its place's category; a thing to do with no place row uses its own category, and with none a bar category does not match it: line 56; test case 4.
- Ask 7 sends `kinds: [activity, place]` (line 736): Ask test. Grep of `kinds: [`, `drinks-`, `rooftop_bar` found no line that contradicts the rule.
- Test failed on the old spec and passes now: outputs above.
Known limits: The "thing to do with no place row" rule (own category, else no match) is my reading of the finding; Nilay may want a different rule. Ask 7's three cards are unchanged; they still hold when rooftop bars that are only places are added.
What is left or risky: nothing

## Founder said
nothing

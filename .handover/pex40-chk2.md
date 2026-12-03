Status: finished
Model and effort I ran as: fable, high
What I did: checked the pex40 fix at 3b9fa2a (tip not moved) against round 1: read the diff, ran both kits' tests, typecheck and lint, and measured the chip tap height in headless Chromium at 390 wide.
Attacked each fix with my own cases in both kits (reasons, links, switch) and took each fix out to see that the new tests fail. Report: `.review/pex40-c1.md`. Nothing fixed.
Verdict: Fixed 4, Still open 0 (findings 1, 2, 4, 12). Kind chips measure 44 (36 before). New from the fix: 1 major, 2 minor, 4 low.
Tests run and result: `pnpm --filter @tonightly/ui-native test`: pass, 742 passed (742). `pnpm --filter @tonightly/ui-web test`: pass, 689 passed (689). `typecheck` in both kits: pass (`tsc --noEmit`, no output). `lint` in both kits: pass (`eslint .`, no output). All in `../pex40-under-review`, under `timeout 900`, through the heavy gate.
What is left or risky:
- New major: the filter hides "9 minutes from you" (`distance.minutes`) when personalisation is off. The spec ties it to location (part 4 rules, Ask 7). Safe side, nothing leaks, but the card differs from the spec. Needs a location setting in the kit, or a spec change. Round 1's own fix line led there.
- New minor: the chip row's 7px padding takes 2px from chips above it on the web app's events, search and explore pages (42, not 44), and from a control closer than 7px.
- New minor: `safeHref()` throws on a link that is not text, so the source line fails to draw.
- Lows: no test presses the native link; broken http(s) addresses pass; the tap test is still a text match; the public list is tied to the spec by a count only.
- Not checked: native tap sizes on a device; Safari and Firefox; the web app's own tests; round 1's open minors 3, 5 to 11, 13 to 15.
- `../pex40-under-review` is left in place, clean, at 3b9fa2a. My temporary test files and code changes there were removed.

## Founder said
nothing

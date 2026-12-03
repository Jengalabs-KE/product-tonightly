# Hand-over: pui02 rev2 (review round 2), attempt 2

Status: finished

Model: opus, effort: high

Branch: `claude/pui02-rev2-a2-sogall` (base `71c5e73`, the tip of `oracle/pui02` after part fix1).

## What this part did

Reviewed the fix diff `d214e445..71c5e739` on `oracle/pui02`. Report only, no fixes. The report is `.review/pui02-r2.md`.

Attempt 1 (`claude/pui02-rev2-a1-mjv5v8`) pushed only a started hand-over and no report, so there was nothing to copy.

## Result

- Round 1's major 1 (page weight): fixed. Five pages measure 250.9 to 257.2 KB of scripts, down 19.8 KB each from the pre-fix code on the same scale, under the 270 KB budget. The v2 icon map is no longer in any built chunk. The new guard test fails without the fix.
- Round 1's minor 2 ("/" in a field inside a web component): fixed. The new tests fail without the fix; checked in Chromium too.
- Nothing the fix broke: same five icons, same sizes, filled on the current tab and on Ask Tilly; labels, links, focus ring and the "/" key behave as before. No test removed or loosened.
- One new finding, low: the guard test checks only direct `Icon`, `ICONS` and whole-kit imports from the v2 kit, so another v2 component would bring the icon map back with the test green.
- Round: 2, Findings: 1, Blockers: 0, Majors: 0, Tests: pass, Verdict: minors only.

## Tests run

Install, `turbo run typecheck --filter=@tonightly/web`, the two targeted web test files (80 tests), three ui-web test files that render the old `Icon` (120 tests), `next build` twice, mutation checks on both fixes, a page weight script and a browser check. All pass. Not run: full suite, lint, e2e, `weight.spec.ts`, CI.

## Founder said

Nothing yet.

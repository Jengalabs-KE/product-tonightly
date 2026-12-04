# plmn07-rev1 hand-over

Status: finished
Model: opus, effort: high

## What I did
Reviewed `git diff origin/main...origin/oracle/plmn07` (tip e64b649) against the fix brief. Report: `.review/plmn07-r1.md`.

Result: 6 findings, 0 blockers, 0 majors (4 minor, 2 low). Tests: pass. Verdict: minors only.

## The four fix findings
1. Web `beforeRevert` and `REVERT_FADE_MS`: fixed in the hook. Gaps (minor): one flag for the whole hook, with no key, so a list cannot fade only the row that went back; `beforeRevert` still runs after the page is left; the test only reads source text. No screen uses the hook or an `.optimistic-revert` rule yet (the builder named this).
2. Sheet Close button 44 by 44: fixed. The selector matches the kit's markup (no portal) and wins over the kit's 36 px. Low: the title is now 4 px off centre; the kit-only 44 by 44 list was not extended.
3. Dark tinted buttons and grouped lists: fixed for dark. Minor: the rules also change light, adding a strong outline around grouped lists in cards.
4. `pointFrom: "area"`: fixed and correct. The contract accepts it, it is sent only with a picked area, and web search never sends a device point.

## Tests
All runnable targeted tests passed: fix test 4/4, optimistic 17/17, kit-only 54/54, search 20/20. Web `tsc --noEmit`: 33 errors, none in changed files (unbuilt `@tonightly/fixtures` and `@tonightly/payments`). Nothing needed a database or browser. The dark and light look was not checked in a browser.

## Notes for the next session
- `turbo run build` fails here with "Exec format error"; `pnpm --filter "@tonightly/ui-web..." run build` works.
- The kit-only test runs only with `--config src/consumer/plan/vitest.config.ts`.
- The search test needs `@tonightly/ui-web` built as well as `@tonightly/geo`.

## Blocked on
Nothing.

## Founder said
(nothing)

# Hand-over: pui05 rev1 (review round 1)

Status: finished

Model and effort I ran as: fable, high (as the launch line of this session says).

## What I did

Reviewed `oracle/pui05` (tip 2dc7c6a) against main at 2de7710a. Report only; I fixed nothing.

The report is `.review/pui05-r1.md`.

- Verdict: minors only. 13 findings: 0 blockers, 0 majors, 9 minors, 4 lows.
- Tests: pass.
- Round 1 was earned: the brief's definition of done, the builder's pasted test output and the self-check with known limits are all there.

## The short version

- The two kit parts do what the goal says and nothing extra. Every "done when" line has a test.
- Link reporting has six edge faults (findings 1 to 6): a second link is never reported; a link the app removes from the field is not reported when pasted again; a link pasted over a link waits for a space or send; an edited link inside a sentence is reported on every key press; a link is reported twice after close and reopen; some closing marks stay in the address. Fix before pui11.
- Nothing stops a double send when the app clears the text late (finding 7).
- Before pui10 can put the sheet on a screen, the kit's `Sheet` needs a footer slot, keyboard avoidance and `keyboardShouldPersistTaps` (finding 8). One part of this, the first tap only closing the keyboard, was not in the builder's known limits.
- The mic is 34 points and `hitSlop` does not make the sheet controls 44 by 44 (finding 9).

## What I ran

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: exit 0.
- `node_modules/.bin/turbo run typecheck --filter=@tonightly/ui-native --filter=@tonightly/mobile`: 6 tasks successful.
- `pnpm --filter @tonightly/ui-native exec vitest run test/tilly.test.tsx test/v2.test.tsx`: 2 files, 322 tests, all pass.
- A probe test of my own for the attack cases (17 cases). I deleted it after the run; it is not committed.
- Not run: lint, the full suite. Nothing was checked on a phone.
- No GitHub Actions, no `gh workflow` command, no CI run.

## Files changed

- `.review/pui05-r1.md` (new)
- `.handover/pui05-rev1.md` (new)

## Known limits of this review

- The phone behaviour in findings 8 and 9 (keyboard, tap targets) comes from reading the code and React Native's documented rules, not from a phone.
- The UI plan text is not in the repo at this commit. I used the rules quoted in the review brief.

## Founder said

Nothing was typed in this session by Nilay.

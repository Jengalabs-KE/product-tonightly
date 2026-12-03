# Review: plwplan, round 2 (fix round)

Reviewed: the fix diff `e8a8a02c..origin/oracle/plwplan` (047959670, part `fix1`). Report only; nothing was fixed.
`main` checked at 85061070.

Round: 2
Findings: 0
Blockers: 0
Majors: 0
Tests: pass
Verdict: clean

## Round 1 major (finding 1): fixed

`apps/web/src/consumer/plan/plan.css:207` now reads `.p2 .plw-sheet { display: contents; --gutter: var(--space-gutter); }`.

- Why it works: the sheet (`kit.tsx:272`, `<div className="plw-sheet">`) is a child of the pitches card's `.plw-card-body`, so `.p2 .plw-card-body > *` (plan.css:116) and `.p2 .plw-sheet` both match it. Both weigh the same (two classes), and the new rule is later in the file, so it wins. `display: contents` does not stop inheritance, so the kit's sheet header (`v2.css:144`, `padding: 8px var(--gutter) 4px`) and `.plw-sheet-body` (plan.css:208) both get 16px again.
- Same value as the kit: `v2.css:7` sets `--gutter: var(--space-gutter)` on `.p2`, and nothing in the kit changes it by width. So the sheet gets the same gutter as the page around it, at 390 and 1440.
- Nothing later undoes it: the only other rule that sets `--gutter` in plan.css or v2.css is plan.css:116, which is earlier. `.p2 .plw-sheet-body > *` zeroes it for the body's children on purpose (the body already pads).
- Seen in the committed shots: `.shots/plwplan/x-plan-pitch-search-390-light.png` and `-dark.png`. The search field, Search button, note field, notice, result list and Close button all sit 16px from both edges.
- Nothing extra: the CSS change is one declaration under `.p2`. The other changes are the test, the shot script (dev only) and the two PNGs.

## Short attacks

| Attack | Result |
| --- | --- |
| Other sheets drawn from a card | Only two sheets exist (`Pitches.tsx:206`, `PlanHome.tsx:114`). "Call the plan off?" / "Leave this plan?" is a direct child of `.plw-page`, not in a card, so it always took 16px and still does. Seen at 390 (my drawing `x-plan-call-off-390-light`): text and buttons 16px in. |
| A rule of equal or higher weight zeroing `--gutter` after line 207 | None in plan.css or v2.css (checked every `--gutter` line in both). |
| 1440 | My drawing `x-plan-pitch-search-1440-dark`: the body is a centred 680px column; Close sits 16px from the right edge, not on it. |
| Light and dark | Both 390 PNGs are correct. In dark, the sheet's "Pitch" button still reads as bare text. That is round 1 finding 2 (open item), and this fix does not make it worse. |
| Anything outside `.p2` | No change. The new declaration is under `.p2`, like every rule in plan.css. |
| Build rules | No hex, `rgb(`, px font size or px radius added. The value is a v2 variable. No behaviour, words, routes or privacy touched. |

## The new test (`_tests/kit-only.test.ts:113`)

- It fails without the fix. I removed the declaration in my working copy, ran `kit-only.test.ts` and got "1 failed | 52 passed (53)": "plan.css gives .plw-sheet no --gutter: expected -1 to be greater than 4526". Then I put the file back (not committed).
- What it tests: the `.p2 .plw-sheet { … }` block must hold `--gutter: var(--space-gutter)`, the block must come after the card's zeroing rule, and the sheet body must pad with `var(--gutter)`. So it tests the declaration itself and the cascade order, not only the order of the text. It does not work out the cascade the way a browser would. For example, a later, heavier rule that zeroed the sheet's gutter would still pass. That fits the file's other stylesheet tests, and the shots cover the drawing. Not a finding.

## Merge with `main` (85061070): no conflict, no clash

- `git merge-tree --write-tree origin/main origin/oracle/plwplan` finished clean (tree bd4d8edc). No file under `apps/web` or `packages/ui-web` changed on both sides since the merge base 761daea1.
- `main`'s changes that touch the plan pages' world:
  - `v2.css`: 62 lines added, all on new `.gf-`, `.bz-`, `.xc-` classes. The plan pages use none of them.
  - `v2/index.ts`, `base.tsx`, `Icon.tsx`: exports and icons added (`dots-three`, `ticket`, `house`), none removed or renamed. Every import in `kit.tsx` is still there.
  - `consumer/layout.tsx`: mounts `TillyShortcut`, which draws nothing. It listens for "/" and skips inputs, text areas, selects and editable elements, so typing "/" in the pitch search or the chat still types. The plan pages bind no "/" key.
  - `consumer.css`, `Nav.tsx`, `lib/nav.ts`: the top bar and tab bar, outside `.p2`. The plan pages' sheet still sits above the shell's bars (z-index 75).
- Not done: I did not merge or run the plan tests on the merged tree. The two sides touch no shared file, and `main` only added things to the kit.

## Rules

- Only the files the fix part may touch changed. No `main` change, no secrets, no client data, no workflow touched.
- No hard-coded path added. The old one in `shots-plwplan.mjs:67` is round 1 finding 11 (open item), and this fix does not make it worse.
- The collect commit 047959670 names the source branch in its message again ("Merge claude/plwplan-fix1-…"). That is round 1 finding 12 (open item, the collect step's, not the fixer's). It is the same, not worse.

## Checks that ran

- `pnpm install --config.strict-dep-builds=false`, then `pnpm --filter @tonightly/ui-web --filter @tonightly/payments run build`, because their `dist` was missing.
- `timeout 900 pnpm --filter @tonightly/web exec vitest run -c src/consumer/plan/vitest.config.ts`: pass, "Test Files 5 passed (5)", "Tests 281 passed (281)".
- The same config, `_tests/kit-only.test.ts` only, with the fix taken out of my working copy: "1 failed | 52 passed (53)", as expected. The file was restored afterwards.
- `node apps/web/src/consumer/plan/dev/shots-plwplan.mjs --all <scratch folder>`: "72 screenshots". I looked at the pitch sheet at 1440 dark and the call-off sheet at 390 light. Not committed.
- Not run: the full suite, `e2e`, lint, typecheck, any CI.

# Review: plwplan, round 1 (part `pages`)

Reviewed: `oracle/plwplan` at fce1642 against `main` at 7cf1cff. Report only; nothing was fixed.

Round: 1
Findings: 12
Blockers: 0
Majors: 1
1. [major] apps/web/src/consumer/plan/plan.css:116 The "Pitch a spot" sheet has no side gutter. The sheet sits inside the pitches card, so it takes `--gutter: 0px` from `.p2 .plw-card-body > *`; the kit's sheet header (`v2.css:144`) and `.plw-sheet-body` (plan.css:207) both pad with `var(--gutter)`. At 390 the search field, the Search button, the note field, the result rows and the Close button touch the screen edges; at 1440 the Close button sits on the right edge. Seen in a drawing made with the builder's own script (`shots-plwplan.mjs --all`, view `x-plan-pitch-search`); the six committed views do not include it. Fix: add `--gutter: var(--space-gutter);` to `.p2 .plw-sheet` (plan.css:206), and add the pitch sheet at 390 to the committed shots.
2. [minor] apps/web/src/consumer/plan/plan.css:114 In dark, a tinted button on a card has no visible shape: the kit's `--secondary`, `--card` and `--sheet-row` are all the same grey (#2A2C32). "Share on WhatsApp", "Copy link", "Confirm this time", "Save privately", "Pitch a spot", "Change", "Send", "Directions" and the sheet's "Pitch" read as bare text (see `.shots/plwplan/plan-voting-1440-dark.png`). A grouped list inside a card has no edge either. Fix: `.p2 .plw-card .btn.tinted, .p2 .plw-itson .btn.tinted, .p2 .grp .btn.tinted { background: var(--fill-2); }` and `.p2 .plw-card .grp { background: var(--fill); }`.
3. [minor] apps/web/src/consumer/plan/kit.tsx:273 The sheet's Close button is the kit's small glass button, 36 by 36 (`.p2 .gb.sm`). The old one was 40 by 40, and the build's rule is 44 by 44 for every control of a stand-in. Fix: `.p2 .plw-sheet .gb.sm { min-width: 44px; min-height: 44px; }`, and add it to the 44 by 44 test.
4. [minor] apps/web/src/consumer/plan/PlanHeader.tsx:72 "I'm in", "Maybe" and "Can't make it" lost their busy state. The old buttons took `loading` (spinner and `aria-busy`); the new chips only go `disabled`. Fix: give `Chip` a `loading` prop that sets `aria-busy` and shows the kit spinner, and pass it on lines 72 to 74.
5. [minor] apps/web/src/consumer/plan/_tests/setup.tsx:14 All 280 tests read markup drawn on the server; none clicks, types, presses a key or runs an effect. The new behaviour in `kit.tsx` has no test: the sheet's Tab trap (lines 256 to 270), the tabs' arrow keys (186 to 193), the switch, and that a busy `ActionButton` blocks taps. Finding 1 also passed every test. Fix: add a few jsdom tests (Tab and Shift+Tab stay in the sheet, Esc closes it and focus goes back, arrow keys move the tabs, a click reaches each handler).
6. [low] apps/web/src/consumer/plan/PlanHome.tsx:122 "Call it off" in the confirm sheet lost its danger look. It was `variant="danger"`; it is now the same filled Cobalt button as "Leave". Fix: a filled danger look in `ActionButton` (the kit's `--error`) when `confirmLeave === "cancel"`.
7. [low] apps/web/src/consumer/plan/plan.css:206 In dark, the "Pitch a spot" sheet (`grouped`) keeps the light rule's `--bg` background. The kit's dark rule (`v2.css:142`, `.p2.p2-dark .sheet.grouped`) never matches, because the plan root is `p2-system`. It is the only `.p2-dark` part rule the plan pages use. Fix: `html[data-theme="dark"] .p2.plw-root .sheet.grouped { background: var(--sheet); }`, and the same under `@media (prefers-color-scheme: dark)` for `html:not([data-theme="light"])`.
8. [low] apps/web/src/consumer/plan/Pitches.tsx:149 The trust label lost its tone: "Unconfirmed" was a warning badge and "Verified" a success badge; all three are now the same grey tag (Verified keeps a seal icon). "Already pitched" (line 223) lost its success tone and tick. Fix: add a warning tag to `kit.tsx`, or the founder accepts the plainer look.
9. [low] apps/web/src/consumer/plan/PlanSections.tsx:44 Icons changed or went: WhatsApp's logo is now a share arrow here and a chat bubble in `Decided.tsx:168`; "Copy link" (line 47), "Can't make it", "Open voting again" and "Call them" lost theirs. The hand-over lists the missing kit icons. Fix: add the icons to the kit, then put them back.
10. [low] .handover/plwplan-pages.md:18 The build hand-over gives each command and its result line, but not the pasted output the round-1 check asks for. Fix: paste the last lines of each run.
11. [low] apps/web/src/consumer/plan/dev/shots-plwplan.mjs:66 A machine path is written in the script (`/opt/pw-browsers/chromium`) as the fallback browser. Fix: keep only `PLW_CHROMIUM`, and say so in the error.
12. [low] .handover/plwplan-pages.md:1 Not the builder's: the collect commit fce1642 on `oracle/plwplan` names an AI vendor in its message ("Merge claude/plwplan-pages-a1-lt61t3 ..."), against repo rule 8. Fix: the collect step should leave the source branch name out of the message.
Tests: pass
Verdict: fix needed

## Was round 1 earned

- Definition of done with a test per edge case: yes (in the brief's context pack).
- Tests and lint run, output in the hand-over: run, yes; the output is summed up, not pasted (finding 10).
- Self-check against the brief, with known limits: yes.

## Each "Done when" line of the build

| Line | Judged |
| --- | --- |
| Only `kit.tsx` imports old-kit components | Met. Read each file; `kit-only.test.ts` holds it. |
| No hex, `rgb(`, px font size or px radius; every colour a v2 variable | Met. Circles use `50%`, which is fine. |
| Each view draws in light and dark | Not fully. The pitch sheet draws without a gutter (1). In dark, tinted buttons on cards lose their shape (2). |
| The theme follows the page | Met. `html[data-theme]` beats the kit's device rule for all 20 colour roles and the 9 depth roles. One part rule is missed (7). |
| Everything the e2e spec uses is in the HTML | Met, by reading the spec line by line against the new markup. Not run. |
| Behaviour unchanged; earlier tests pass | Handlers, submits, conditions, words, ids and links are all there. One busy state is lost (4). I did not re-run the 205 (full suite is out of scope here). |
| A private budget of 4321 never shows to the organiser | Met. No view shows more than before. |
| At most one filled button per view state | Met. |
| `aria-label` on wordless buttons; 44 by 44; focus outline kept | Not fully: the sheet's Close is 36 by 36 (3). The rest is met. |
| No colour pair of its own; pages outside `/plans` untouched; `v2.css` only in the plans layout | Met. |
| Screenshots of the six views at 1440 and 390, light and dark | Met (24 files). Sheets are not among them, which is how 1 slipped by. |
| Look: one filled Cobalt button, radii, capsule chips, Jacaranda only on Tilly, centred column | Met, but for 1 and 2. |

## Checked and found fine

- `initial` props: each only seeds a `useState`, or is a fallback after the live value (`PlanHome.tsx:41-42`). Pages never pass them, so nothing changes.
- Logic files: `usePlan.ts`, `squareup-action.ts`, `deadline.ts`, `words.ts` are not in the diff.
- The e2e spec, by reading: the groups and pressed buttons, `getByText("Works for me")` landing on the button, labels, `.c-keycode`, `li.c-pitch` with its radios and `aria-checked`, the dialog's name, the list items inside it (the kit's `GroupedList` wraps each row in `li`), one Close inside the dialog, the tabs, the `#itson-h` region, the Square up link, `#shares-h` and its parent.
- The sheet: closed sheets are not in the page; Esc and the dimmed area close it; focus moves in and goes back; Tab and Shift+Tab stay inside, with the same logic as the old sheet. It sits above the shell's bars (z-index 75 against 30).
- The tabs: the same arrow, Home and End logic as the old ones.
- Me, Privacy and the privacy screen get `OldCard`, the same markup as before. Home's strip gets the old kit's parts.
- Leak: every rule in `v2.css`, the v2 `tokens.css` and `plan.css` sits under `.p2`. No page outside `/plans` has a `.p2` root, so nothing changes there after navigation.
- Merge with `main` (7cf1cff): a trial merge is clean. `main` changed nothing under `apps/web` or `packages/ui-web` since the task started.
- Rules: only allowed files changed; made-up data only (the phone numbers are `+254000000111` and `+254000000222`); no secrets; no workflow touched.

## Checks that ran

- `timeout 900 pnpm --filter @tonightly/web exec vitest run -c src/consumer/plan/vitest.config.ts`: pass, 5 files, 280 tests.
- `timeout 900 pnpm --filter @tonightly/web exec vitest run -c "app/(consumer)/night/vitest.config.ts"`: pass, 2 files, 66 tests.
- `node apps/web/src/consumer/plan/dev/shots-plwplan.mjs --all <scratch folder>`: 72 drawings, to look at the states the builder did not shoot. Not committed.
- Not run: the full suite, `e2e`, `e2e:db`, lint, typecheck, any CI.

## Why finding 1 is a major

The work of this task is the drawing. This sheet is on the main path (every pitch goes through it), and it draws wrong every time, at both widths. It is not an edge case. The fix is one line.

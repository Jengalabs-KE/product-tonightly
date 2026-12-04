Status: finished
Model and effort I ran as: sonnet, high
What I did: Merged origin/main (pdes01, e0b900dd) into the pdes13 work. All 11 conflicts took main's side, because pdes01 already built its own kit bridge. I added back only pdes13's dark-button reference fill (keys, one contrast pair, token pins), and ran the sync scripts and the contrast report.
Files changed (against main; the merge itself also brings main's files unchanged and pdes13's earlier .handover and .shots files):
- packages/ui-native/src/tokens/extra.json, packages/ui-web/src/tokens/extra.json (see Known limits 1: not on the brief's list)
- packages/ui-native/src/a11y/pairs.ts, packages/ui-web/src/a11y/pairs.ts (one pair added)
- packages/ui-native/test/tokens.test.ts, packages/ui-web/test/tokens.test.ts
- packages/ui-native/src/tokens/generated.ts, packages/ui-web/src/tokens/generated.ts, packages/ui-web/src/styles/tokens.css (sync script output)
- packages/ui-native/CONTRAST.md, packages/ui-web/CONTRAST.md (contrast report output; main's copies were stale, still the v1 colours and 168 checks)
- scripts, Button.tsx, kit.css, snapshots: identical to main (no diff against origin/main)
- .handover/pdes13-resolve1.md
No migration.
Wiring files touched: none
Tests run and result:
- `grep -rn '^<<<<<<<\|^>>>>>>>' packages/`: pass (no output)
- `pnpm --filter @tonightly/ui-native exec vitest run`: pass, Test Files 15 passed (15), Tests 1240 passed (1240); `test/explore.test.tsx` alone: Tests 78 passed (78)
- `pnpm --filter @tonightly/ui-web exec vitest run`: pass, Test Files 14 passed (14), Tests 1255 passed (1255)
- `pnpm --filter @tonightly/ui-native --filter @tonightly/ui-web typecheck`: pass (tsc --noEmit, both Done)
- `node scripts/sync-tokens.mjs --check` in both kits: "Tokens are up to date."
- Contrast report both kits: 166 checks, 0 fail
- `vitest run -u` in both kits: changed nothing (git status clean)
- Not run: lint, apps/* tests, turbo, any GitHub Action.
Self-check against the brief:
- origin/main merged, no marker left: yes, the grep is empty and the merge commit is 8fd097d.
- Generated token files are script output: yes. I ran both sync scripts after the last edit, `--check` passes, and the "tokens up to date" tests pass.
- Pairs and token checks from both sides kept: partly. Every pair and check is kept except those whose meaning main replaced (see Known limits 2). Where both sides differ, main's value wins, as the brief says.
- Explore snapshot passes (78), diff holds only allowed changes: yes, but it needed no regeneration. After the merge it passed as it stood, and `-u` wrote nothing. Every snapshot file in both kits is byte-identical to origin/main, so the diff against main is empty. The brief expected it to be out of date; that was true only for the pdes13 role maps, which I dropped.
- Both kits' tests and typecheck pass: yes, counts above.
- Hand-over lists every file and says `Status: finished`: yes.
Known limits:
1. extra.json is not on the brief's file list. The merge auto-merged it, mixing both sides, and the pdes13 part of it broke main's snapshots (the `success` override) and carried dead role maps. I cut it back to main's version plus the two `button-dark` keys. Please accept this one edit outside the list.
2. pdes13 things dropped because main replaced them: (a) the `roles` block and `applyRoles` (flare to Jacaranda 300, moon gradient, success to Success 700, web shadow-glow off): pdes01 retired the Glow button, set the Flare stamp to white text and added `success-text`, so the role maps would break main's pairs and snapshots; (b) the whole-v2 source (pdes13 took type, spacing and radii from v2): main keeps them from v1 (decision 3), so the native `radius.lg` pin is 20 again; (c) the "Glow button" pairs: pdes01 removed them with the button; (d) the theme-aware "Dark button" text pair: same name as main's, so main's (white on ink) wins; (e) the dark button drawing `button-dark` (grey-200 fill): main draws `ink-fill` and pdes01's `systemRules` test pins `.tn-btn-dark` to it.
3. The kept pair "Dark button fill on page" and the two `button-dark` keys are a reference only: no component draws them. The dark kind draws `ink-fill`, which is `#2A2C32` on the `#17181C` page in dark, about 1.3:1 against the 3:1 that pdes13 fix1 wanted. pdes01 chose that grey on purpose and pins it, so I did not change it.
4. The Part-Token check command prints 76 commits. They are main's own commits that came in through the merge, which the brief requires; I cannot amend them. With `--first-parent` it prints nothing: all my commits carry the token.
5. The brief's Needs list says `.handover/pdes01-*.md` on main. They are not on main; they live on `origin/oracle/pdes01` (pdes01-fix1.md, resolvm, rev1 and others). I read them there, and also the pdes01 commit and `docs/design/fix-2026-12-04/pdes01/REVIEW-round1.md` on main, and carried on, because the files only describe what is already in main's code.
What is left or risky:
- Decision for Nilay: does the dark "I'll book myself" button need the 3:1 fill (pdes13 fix1, grey-200) or stay on pdes01's grey-800 `ink-fill`? If 3:1, change pdes01's `ink-fill` roles and its `systemRules` test (not this part's files); then the `button-dark` keys and the reference pair can go.
- The merge brings pdes13's earlier `.shots/pdes13/` images and `.handover/pdes13-*.md` files in unchanged.
- Several `pnpm` runs reinstalled node_modules in this container (an "ignored build scripts" warning for esbuild; tests ran fine).

## Founder said
nothing

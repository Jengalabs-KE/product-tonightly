Status: finished
Model and effort I ran as: sonnet, medium
What I did: Added a systemRules test for the Reduce Motion block, saw it fail, then added one rule to kit.css.
The rule `.tn-root .tn-btn .tn-spinner { animation: tn-show 0s linear 300ms forwards !important; }` sits inside the reduce block. It beats `.tn-root *` by specificity (three classes against one), so the ring appears after 300 ms and does not spin. All other `.tn-root` animations stay off.
Files changed: packages/ui-web/src/styles/kit.css, packages/ui-web/test/systemRules.test.tsx, .handover/pdes01-fix2b.md
Wiring files touched: none
Tests run and result:
- Old CSS, `npx vitest run test/systemRules.test.tsx`: FAIL. "Tests 1 failed | 14 passed (15)". The new case "under Reduce Motion the v1 button spinner still appears after 300 ms and does not spin" failed with: expected '' to match /animation: tn-show 0s linear 300ms forwards !important/.
- New CSS, `npx vitest run test/systemRules.test.tsx test/play.test.tsx test/snapshots.test.tsx`: pass. "Test Files 3 passed (3), Tests 136 passed (136)".
- `npx tsc --noEmit` in ui-web: pass, no output.
- `npx eslint .` in ui-web: pass, no output.
- Chromium check (script kept outside the repo, real kit.css, a `.tn-btn .tn-spinner` inside `.tn-root`, 700 ms wait):
  reducedMotion 'reduce': opacity "1", animation-name "tn-show" (no spin).
  reducedMotion 'no-preference': opacity "1", animation-name "tn-spin, tn-show" (spins, as before).
Self-check against the brief:
- New test fails on old CSS and passes on new: yes, outputs above.
- Under Reduce Motion the v1 spinner appears after 300 ms and does not spin: yes (new test and Chromium: opacity 1, only tn-show).
- Without Reduce Motion the spinner is as before (hidden, shown at 300 ms, spinning): yes. The existing spinner case and the "nothing loops" case pass unchanged, and Chromium shows tn-spin plus tn-show.
- Hand-over says finished and is pushed: yes.
Known limits: The Chromium check used a minimal page with the real kit.css, not the full Next app. The test reads CSS text, so the Chromium check is what proves the computed result.
What is left or risky: nothing

## Founder said
nothing

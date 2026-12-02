Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), medium
What I did: Fixed the one major in .review/g3disc-r2.md (finding 1): a Severe allergy is no longer undone by a default on filters or menu.
Files changed: design/prototype-v2/screens-discover.js, tests/prototype-discover.test.mjs, .handover/g3disc-fix2.md

| Finding | Change | Test |
| --- | --- | --- |
| 1 major (filters vs allergies, menu) | Filters: "Hide places that can’t confirm" is on, locked (`toggle(true,{disabled:true})`), sub-line "On because Peanuts is set to Severe · change in Tune Tilly", links to allergies. Menu: unconfirmed Chicken malai kebab removed; note now "8 dishes hidden: 7 with peanuts or shellfish, 1 not confirmed (Peanuts is set to Severe)." | `node --test tests/prototype-discover.test.mjs`: 2 pass after, 2 fail before (stashed the change). Shot filters-light.png shows the switch on and dimmed. |

Tests run and result:
- node --test tests/prototype-discover.test.mjs: pass (`# pass 2`, `# fail 0`)
- node --check design/prototype-v2/screens-discover.js: ok
- python3 design/prototype-v2/shoot.py (all 14 screens, light and dark): ran to the end, no error; I looked at filters-light.png only
- bash check-kit.sh --list | grep -c discover: 0 (before: 0)
- board render with google-chrome (chromium is not on PATH here): `grep -c 'class="fr '` = 228, no script error
Self-check against the brief:
- Each blocker and major has a fix and a test: the review has 0 blockers and 1 major, fixed, test above.
- No file outside the list changed: only the files listed above; shots/ restored, not committed.
- Hand-over says finished and is pushed.
Known limits: Minors and lows (findings 2 to 20) are deliberately not fixed; the brief says majors only. The kebab is dropped, not flagged, so the menu has two grill dishes. Menu shots not individually viewed. vitest is not installed in this container, so the test is plain node:test.
What is left or risky: the locked switch uses the kit's `.sw.dis` look (dimmed); the sub-line sits below the fold of the filter sheet until scrolled.

## Founder said
nothing

Check: g3disc targeted, after fixf (head fef8dd9)
Reviewer: opus, high
Result: clean

Scope: the two majors in `.review/g3disc-r3.md` (the newest round; no earlier `g3disc-c*.md` exists). The fixf part's own change (`git diff 44b9c09..HEAD`) is only `.handover/g3disc-fixf.md`. Its merge of origin/main brought no change to `screens-discover.js` or `styles-discover.css`. The code fix itself came in fix3 (46ce600), which is already on `origin/oracle/g3disc`. I checked it at this head.

| Finding | Severity | Fixed / still open / new | Evidence (file:line or test output) |
| --- | --- | --- | --- |
| r3-1: menu counts let 5 unconfirmed dishes show to a Severe-allergy user | major | Fixed | `design/prototype-v2/screens-discover.js:297` "36 of 42 dishes confirmed. The other 6 are hidden for you." and `:298` "13 dishes hidden: 7 with peanuts or shellfish, 6 not confirmed (Peanuts is set to Severe)." 42 − 36 = 6 unconfirmed, all 6 hidden, 7 + 6 = 13. No shown dish has `confirmed: false` (grep finds none), and the kebab is gone. `tests/unit/prototype-discover.test.ts:14-25` asserts the counts agree. My run: `vitest run unit/prototype-discover.test.ts`: Test Files 1 passed (1), Tests 2 passed (2). |
| r3-2: no lint and no raw test output; the package's tests not run; menu not looked at | major | Fixed | fixf hand-over pastes the `@tonightly/tests` lint, typecheck and vitest count lines (r3 allows this instead of the turbo filter). fix3 hand-over says it looked at menu in light and dark, and fixf changed no screen. My re-run in `tests/`: `eslint .` exit 0; `tsc --noEmit` exit 0; `vitest run`: Test Files 11 passed (11), Tests 201 passed, 4 expected fail, 48 todo (253). This matches the hand-over exactly. `node --check screens-discover.js` ok. |
| r3-3: no screen shows how an unconfirmed dish looks; `confirmed: false` branch of `dish()` is now unused; screen name "unconfirmed dishes show no allergen chips" (`screens-discover.js:295`) is now only partly true | minor | Still open | Left on purpose (majors only). |
| r3-4: test not run by a runner; greps the source | minor | Partly fixed | Now `tests/unit/*.test.ts`, which `tests/vitest.config.ts` includes. It still reads the source text and does not render the screen. |
| r3-5: locked switch row has no chevron or lock cue (`screens-discover.js:183`) | low | Still open | Left on purpose. |
| r3-6: fix parts run on Sonnet medium, not the Opus designer GROUPS.md names | low | Still open (repeats) | fix3 and fixf hand-overs both say "sonnet, medium". This is for the orchestrator. |
| r3-7: merge commits name the AI vendor | low | Still open | `b4bf729 Merge claude/g3disc-fix3-a1-… into oracle/g3disc`. This is for the orchestrator. |
| New: fixf hand-over describes the silent lint and typecheck output ("no output after …") instead of pasting the terminal lines, and did not re-render screens | low | New | No effect on the result: on a pass, eslint and tsc print nothing, and no screen changed in fixf. |

No blocker or major is left open, and none is new. Round 2 minors and lows 2 to 19 still stand as open items, as r3 noted.

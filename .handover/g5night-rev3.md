# Hand-over: g5night rev3 (review, round 3)

Status: finished
Model and effort I ran as: opus (Opus 5.5), high
Branch: claude/g5night-rev3-a1-isk8rk (based on oracle/g5night at acb272e, after fix2)

What I did: I reviewed the fix2 diff (14b2091..acb272e) against the three round 2 majors. Then I looked for anything the fix broke. I shot the six changed screens in light and dark with Playwright, plus scrolled views of party-new, night-empty and report-safety-sent, and looked at every shot. I checked every go target, rendered the board, ran the kit guard, and ran the tests package's tests, lint and typecheck. This is a report only; no screen file changed.

Result: **minors only.** 8 findings: 0 blockers, 0 majors, 4 minors, 4 lows. Full report: `.review/g5night-r3.md`.

- All three round 2 majors are fixed, each with a test. The safety report has its own end. night-empty leads with a Kanzi Rooftop suggestion and has no glow. party-new's name is a white row in Details.
- Every G5 screen now scores 9 or above.
- Minors: tapping any safety reason ticks "Someone made me feel unsafe" (prototype wiring); the "disabled send" test passes without testing the safety button; the Kanzi card uses the Saffron Yard photo; the fix2 hand-over shows no lint or typecheck run (I ran both: clean).
- Round 2 minors 4 to 12 and lows 15 to 19 are still open. Under decision 144 they go to OPEN-ITEMS with these new minors.

Tests run and result (on origin/oracle/g5night at acb272e, in a scratch worktree):
- `cd tests && npx vitest run`: "Test Files 3 passed (3), Tests 27 passed (27)".
- `eslint tests/unit/g5night-fix2.test.ts`: no problems. (`screens-night.js` gives no-undef errors for the kit's globals. That is true of every prototype screen file, and no package lints `design/`, so it is not a finding.)
- `cd tests && tsc --noEmit -p .`: exit 0.
- `check-kit.sh --list`: 0 hits in screens-night.js and styles-night.css.
- Board (Playwright): `{"fr":210,"errs":[]}`.
- Link check: every `go:` and `back:` in screens-night.js resolves to a screen id.
- Shots (Playwright, 457×916): night-empty, party-new, report-safety, report-safety-picked, report-safety-sent and report-sent, in light and dark, plus three scrolled views. `shoot.py` wrote no files in this container (headless Chrome exited at once), so I used a Playwright script in the scratchpad. No shots were committed.

Tests: pass. Verdict: minors only. Round 3 ends review for G5 (no blocker, no major, Tests: pass).

KIT notes carried for the Mac: on-photo status bar and glass buttons do not flip under `.scrolled`; sheetHead has no background on scroll; `li({ danger })` leaves the icon blue; the kit needs an inline text row in `li()` (finding 5).

What is left or risky: nothing blocking. Minors go to OPEN-ITEMS.

## Founder said

nothing

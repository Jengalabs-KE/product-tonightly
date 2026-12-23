# PF35F, first review: hand-over

Status: finished

Model: as named in the brief. Effort: high.

Result: 0 blockers, 1 major, 4 minors. Tests: pass. The full report is `.review/pf35f-r1.md`.

The major: when the timer locks a full vote where no vote counts, the line can say "Wanjiru confirmed it." although nobody did. The fix is one line plus tests; I tried the line and it works.

## What changed

- `.review/pf35f-r1.md`: the report.
- `.handover/pf35f-rev.md`: this file.
- No product code. The merges, the test edits and the trial fix were local, and none were pushed.

## Tests run

On the branch merged locally with `origin/main` at `2331776c4`:

```
API, 4 files:            Tests  65 passed (65)
API, 11 files:           Tests  118 passed | 10 expected fail (128)
Web, 47 files:           Tests  822 passed (822)
Phone, 12 files:         Tests  158 passed | 2 skipped (160)
Journey F7 and F9, as committed:            2 failed (sign-up helper broken on main)
Journey, all, with a temporary helper edit: 16 passed (1.3m)
```

Again on `origin/main` at `3892a1512`:

```
API plans-lock-line:     Tests  11 passed (11)
Web why-once:            Tests  4 passed (4)
Phone screens:           Tests  28 passed (28)
```

Type checks (api, web, mobile, tests) and lint on the changed files: clean.

## Done when

- **F7 closed:** the words, yes. Asking the organiser to choose is still open, for Nilay (finding 2).
- **F9 closed:** yes, on web, guest page and phone.
- **A locked or tied plan says what really happened, web and phone:** no, one case is left (finding 1).
- **No one's private limits shown:** yes. One phrase gives a weak hint (finding 3).
- **Diff tests and type checks run:** yes.
- **Report only, counts and "Tests:" at the top:** yes.

## Known limits

- Phone checked by its screen tests, not on a real phone.
- The full suite was not run.

## What is left

- The builder fixes finding 1, then a second check.
- `main` needs the one-line edit to the journey's sign-up helper (`tests/journey/support/steps.ts:11`).
- Nilay decides whether a full tie asks the organiser first.
- This branch's name does not follow the naming rule. Rename or cherry-pick when landing.

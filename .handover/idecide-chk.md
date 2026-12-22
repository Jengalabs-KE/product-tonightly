# idecide-chk: hand-over

Status: finished

Task: round 2 check of the "I decide" fix. Report only. 22 Dec 2026.
Ran as: model opus, effort high (as the brief set). No helpers.
Branch: the one this session was given. Its name does not follow the naming rule in CLAUDE.md.

Result: 0 blockers, 1 major, 4 minors. The full report is `.review/idecide-c1.md`.

**The major:** after the plan's time the guest's bill is on the link again, but it starts one full screen down, under "there's nothing left to answer" and blank space. The fix is small and in one web file.

## Founder said

Nothing typed in this session.

## What changed

Only `.review/idecide-c1.md` and this file. No product code. The merges were local and are not pushed.

## Tests run

On the fix + main at `4b5b5ff6`:
- API, whole suite in three parts: `Tests 437 passed | 1 expected fail (438)`, `Tests 465 passed | 9 expected fail (474)`, `Tests 506 passed (506)` (five are throwaway probes of mine, not committed)
- Web: `Tests 1868 passed (1868)`

On the fix + main at `76cfb9e5`, which holds pfw5:
- Web: `Test Files 107 passed (107)`, `Tests 1896 passed (1896)`
- Contracts: `Tests 317 passed (317)`. Huddle engine: `Tests 236 passed (236)`
- API, "I decide" and guest files: `Tests 99 passed (99)`
- Typecheck, web and API: clean
- `First screens: 60 measured, 0 over 300.0 KB`
- Browser: `4 passed` ("I decide" on the real API), `58 passed` (guest page)

## Done when, line by line

- Each round 1 finding checked: **done**. Closed: 2, 3, 4, 5. Partly closed: 6, 7, 8. Finding 1 is closed for the organiser, not for the guest.
- What the fix broke near it: **done**. Nothing found. The bill's position was there before the fix.
- Checked together with pfw5 on main: **done**. They work together.
- How to settle the conflicts: **done**, in the report. `guest-v2.css` and `STATUS.md` conflict. `votes/routes.ts` no longer does.
- API, contracts and web tests, typecheck, first-screen check: **done**, all pass.
- `.review/idecide-c1.md` written: **done**.

## Known limits

- No real phone, and no real WhatsApp preview.
- The booking screen was not clicked through signed in.
- Lint, the phone app's tests and the `tests` package were not run.

## What is left

- Fix the major, with a browser check that the bill is on the first screen, then a short check of that one change.
- Minors 2 to 5, when wanted.
- Landing, with the conflicts settled as the report says.

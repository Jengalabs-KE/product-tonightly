# pfw1-chk hand-over

Status: finished

22 Dec 2026. Ran as: the model set in the brief, effort high. (Model names are left out of committed files; the model is given in the session's reply.) No helpers were started. Nilay typed nothing in this session.

## What changed

- `.review/pfw1-c1.md`: the round 2 report. 5 findings: 0 blockers, 1 major, 4 minors.
- This file. No code was changed.

**Verdict: not ready.** The major: leaving a page while the sign-in is being renewed can now sign the person out. One line and a test fix it.

## Tests run

On a local merge of main (`76cfb9e5c`) and the fix (`65c82e9e3`), not pushed:

```
packages/ui-web        Test Files  17 passed (17)     Tests  1341 passed (1341)
apps/web               Test Files  109 passed (109)   Tests  1793 passed (1793)
typecheck, lint        exit 0 in both
guest browser tests    58 passed (33.3s); with motion on 58 passed (36.0s)
first-screen-check     58 measured, Budget kept, exit 0
shared sign-in helper  1 failed (finding 3)
```

## Done when

- Is each round 1 finding closed: answered. Three closed, two not (the late button press, the old labels).
- Did the fix break anything near it: yes, the sign-in renewal (finding 1). Booking page, sheets, page fade and fonts work.
- Does it hold together with pfw5: yes.
- How to settle a merge conflict: none today; written down for when main moves.
- Tests, typecheck, guest browser tests and page sizes: run, in the report.
- `.review/pfw1-c1.md` written: yes.

## Known limits

- `.review/pfw1-r1.md` was not in the repo. Round 1's findings came from the brief.
- Browser checks used Chromium and a made-up API. No Safari, real phone, screen reader or database.
- Findings 4 and 5 are by reading, not run.
- The fixes for findings 1 and 2 were tried in a throwaway copy only.

## What is left

A fix pass for finding 1, best with 2 and 3. Then a short check and landing, by the orchestrator.

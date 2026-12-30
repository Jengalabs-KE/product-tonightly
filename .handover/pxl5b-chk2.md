# pxl5b-chk2: Tilly hears an age, an allergy and the way home (check, round 2 of 2)

Status: finished
Model and effort: as the brief set them (effort high). The closing message names the model; the repository does not.
Reviewed: `f4adbb81d` against the first version `041fda300` and `origin/main` at `16cf127c3`.

## What changed

- `.review/pxl5b-r2.md`: the report. 0 blockers, 5 majors, 6 minors. May it land: no.
- This hand-over. No code was changed. The fixes that I tried stood in a throwaway copy, which is gone.

## The result in short

- Every safety sentence of the first check is answered well now.
- New ordinary safety sentences: 6 of 185 wrong here, 148 of 185 on main.
- Worse than main: one point about age (major 1), and some ordinary harmless questions that come back empty (major 5).

## Tests run

- Whole of services/agents: `Test Files 63 passed (63)`, `Tests 3721 passed (3721)`.
- The Ask tests of the API, all 21 files, in three parts: `Tests 90 passed (90)`, `Tests 91 passed (91)`, `Tests 48 passed (48)`.
- The new tests on the older code are red: `Tests 232 failed | 304 passed (536)` in services/agents, `Tests 3 failed | 24 passed (27)` in the API.
- With the tried fixes, in the throwaway copy: `Tests 3721 passed (3721)`.
- My own sentences: 351 from the list, 346 new and 355 aimed at the weak spots, each asked six ways on this branch and on main.
- No workflow was run. No real model was called.

## Done when

1. Every sentence of A to F, three people, two readers: done, clean on safety.
2. 300 new sentences or more: done, 346, with 82 for age, 83 for allergy, 78 for the way home and 103 harmless. Hard and ordinary ones are counted apart.
3. Kept anywhere new, and taking back: done. Nothing new is kept. One way of taking back is missing (minor 2).
4. Worse than main: done. Majors 1 and 5.
5. New tests red without their change, older ones none weaker: done.
6. The report is pushed and no test runs any more: yes. The test database that I started is stopped.

## Known limits

- The new sentences are mine. Some of the Sheng is a guess.
- Types and lint were not run again.
- Not looked at: the app and web screens, WhatsApp, voice, a real model.

## What is left

- Majors 1 and 5 first, then 2 to 4. The sentences and the tried fixes are in the closing message.
- `docs/OPEN-ITEMS.md` conflicts with today's main. Keep both sides.

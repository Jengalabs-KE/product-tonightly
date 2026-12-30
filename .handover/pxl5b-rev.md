# pxl5b-rev: check of pxl5b, round 1 of 2

Status: finished
Model and effort: as the brief set them (effort high). The closing message names the model; the repository does not.

## What changed

- `.review/pxl5b-r1.md` (new): the report. No code was changed.
- Verdict: may it land: **no**. Blockers 0, majors 5, minors 7.

## Tests run

- services/agents, whole, at `041fda300`: `Test Files 62 passed (62)`, `Tests 3185 passed (3185)`
- The same merged with main at `f6747b16b`: `Test Files 62 passed (62)`, `Tests 3185 passed (3185)`
- Ask tests of the API, 21 files on a local test database: `226` passed in all (`70`, `17`, `42`, `71`, `26`)
- API `guest-pitch-ask`, `ask-rungs`, `cost-map`: `Tests 28 passed (28)`
- The new test on the code of main: `Tests 219 failed | 53 passed (272)`
- My own: 477 sentences, six ways each, and 21 sentences over the API for three people. Types and lint: no error.

## Done when

1. Own sentences, three languages, three people: done, 330 on the safety side. Majors 1 to 3.
2. A pretend reader that is wrong on purpose: done. It adds no gap.
3. The harmless side: done, 147 sentences. Majors 4 and 5.
4. Nothing new asked, kept or sent: checked. One minor about what is kept.
5. New tests red without their change: yes. No older test changed. Seven changed lines have no test (minor 4).
6. The report is pushed and no test runs any more: yes. The local database and its server are stopped.

## Known limits

The detail of the open safety findings is only in the closing message, because the repository is public. The API tests were not run on the code merged with main. The Swahili and Sheng were not read by somebody who speaks them every day.

## What is left

The author mends majors 1 to 5; then round 2 with new sentences.

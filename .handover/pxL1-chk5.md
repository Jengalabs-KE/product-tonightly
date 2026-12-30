# pxL1-chk5: short check of the repair after round 4, the last

Status: finished
Ran as: the model and effort named in the brief (effort: high). No helpers.
Reviewed: `1a4dec989` against `aac299dfe` and `main` at `d05640136`. `main` is at `14a90f3ab` by now: phone tests only, and the join has no clash. The report is `.review/pxL1-r5.md`.

This repository is public. Open privacy points stand here by page and severity only. The orchestrator has the detail.

## Result

Blockers 0, majors 2, minors 3. May it land: **yes**, the API first, then the website.

- Major 1, Ask page, privacy. On `main` too, and wider there.
- Major 2, Ask page and `/me/privacy`, privacy, with one sentence that is then not so. The question is on `main` too, and wider there. The sentence is new.

## What changed

Two files: the report and this hand-over. No code. A trial repair of major 1 was played on a copy and is not in the repository.

## Tests run

The website (the two pages and what they use), then the builder's random days:

```
 Test Files  25 passed (25)
      Tests  345 passed (345)
 Test Files  1 passed (1)
      Tests  5 passed (5)
```

The API on a real database, in two parts (6 tests in the first are the checker's own):

```
 Test Files  4 passed (4)
      Tests  38 passed (38)
 Test Files  4 passed (4)
      Tests  38 passed (38)
```

Contracts, and the size with the build of the web app:

```
 Test Files  30 passed (30)
      Tests  379 passed (379)
First screens: 67 measured, 0 over 300.0 KB; biggest /takes at 295.0 KB.
```

The checker's own: 20 walks in a real browser (17 right, 3 wrong: major 1 twice, major 2 once), 14 set-ups of 3,000 random days, and 24 pieces taken out, all red.

A first run of the web tests failed because the shared packages were not built yet. After the build all passed.

## Done when

1. The three majors, near forms, own random days: done. 0 questions after a saved no on the website, but for a set-up made to meet major 1.
2. The API: done.
3. A database step: there is none in this change.
4. The sentences and the consent words: done. One sentence is not always so (major 2). The consent words are byte for byte those of `main`.
5. New tests red without their change: done.
- The report is pushed, and no test, server or database runs any more.

## Known limits

- The browser walks used a stand-in for the API.
- Storage refused altogether was played at random only.
- No real phone, no screen reader, Chromium only.
- The branch name was given to this session. By decision 146 it should be renamed when it lands.

## What is left

- The orchestrator decides on the two majors. Major 1 has a small repair. Major 2 needs other words from the owner.
- The ready rows are in the report.

## Founder said

Nothing in this session.

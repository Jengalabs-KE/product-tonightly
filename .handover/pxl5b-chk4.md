# pxl5b-chk4: check of pxl5b-fix3, the last round

Status: finished

Model and effort: the ones the brief names, for the whole run, no helpers. The name is in the closing message of the session, not in this public file.

## Founder said

(nothing)

## What changed

Only two files: this one and `.review/pxl5b-r4.md`. No code was changed. Small repairs were tried in a throwaway copy, which is deleted.

Result: 0 blockers, 6 majors, 6 minors. May it land: no, by the measure of the brief. It is still far safer than main.

## Tests run

On `93a5399f1`, each in the foreground:

```
services/agents, all (3 parts)          Tests  1389 passed (1389)   Tests  2301 passed (2301)   Tests  1090 passed (1090)
apps/api, Ask (21 files, 3 parts)       Tests  90 passed (90)   Tests  95 passed (95)   Tests  48 passed (48)
apps/web, 2 files                       Tests  57 passed (57)
apps/mobile, 1 file                     Tests  13 passed (13)
```

Red without the change:

```
said-ways.test.ts on the source of d427b1073      Tests  348 failed | 197 passed (545)
said-safety.test.ts, old stream.ts and guest.ts   Tests  2 failed | 29 passed (31)
```

My first run of the last line had 5 red. Three came from a database that still held rows of my own check. On a fresh database it was 2.

NOT run: types, lint, the other web, phone and API tests. No GitHub Actions.

## Done when

- The report is pushed: yes, `.review/pxl5b-r4.md`.
- No test runs any more: yes. The local database and its server are stopped.

Point by point:
1. The four majors of round 3, by the brief's sentences and three near forms each: done.
2. 300 new sentences, written before the rules were read: done. 60 ordinary and 10 hard for each safety kind, 80 and 10 harmless.
3. The two lines that always stand: done, over the API for a guest, a member and a plan's guest, and the guest page in a browser.
4. Worse than main or `d427b1073`: answered in the report.
5. New tests red without their change: yes.

## Known limits

- The measure speaks of 70 ordinary sentences of a kind. I had 60, as round 3 did. The way home is over the limit already; the two others are at 2 and 1.
- The website's answer was not drawn in a browser this time. Its page did not change since round 3.
- The Swahili and Sheng are mine, and some of it is a guess.
- No real model was called.

## What is left

- The orchestrator decides on landing, with the closing message of this session at hand.
- The hand-over of pxl5b-fix3 found no record of the founder's yes to this work. That is still open.
- The rows in the report go to `docs/OPEN-ITEMS.md`. I did not add them.

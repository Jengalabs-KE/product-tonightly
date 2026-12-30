# pxkit2-fix2: the box where one writes to Tilly, the one extra repair

Status: finished

Ran as: the model tier and effort the brief named, effort medium. The model's name is left out of this pushed file, per the session rule.

Started from `claude/pxkit2-fix1-1h3bcm` (5c24ce914). The check it answers is `.review/pxkit2-r2.md`, copied in. The branch this session was assigned does not follow the repository's branch-name rule; give it another name when it lands, and keep the old name out of the merge subject.

## What changed

| Item | What was done |
| --- | --- |
| Major 1, raw letters in an address | The two lines the check tried, in both files. A host is not cut before its first dot. Such letters straight after "/", "=", "-" or "_" past the host stay in the address; after the first slash only when more of an address follows. |
| Major 2, over 200 letters | Send sends nothing, the text stays, and the line under the field says it was not sent. |
| Older A, second tap | Tilly's answer buttons (and the example chips), "Try again" and the suggestions share one check. A question given up as too slow can still be tried again. |
| Minor 1, iPhone | "Not added" and "Not sent" are announced, once per refusal. Android speaks the live line itself. |
| Minor 2, host starting "-" or "@" | It has its card again, as on main, and nothing of it is asked. A bare "-" or "@" is still no address. |
| Minor 3 | A row. |
| Minor 4 | A row. With major 1's lines the second address's rest is no longer asked; the two are read as one address, one card. |
| Older B, C, D | Rows. |

Files: `packages/ui-native/src/v2/tilly.tsx`, `apps/mobile/src/features/ask/anywhere/shared/links.ts`, `apps/mobile/src/features/ask/anywhere/TillyAnywhere.tsx`, three test files, `docs/OPEN-ITEMS.md` (six rows).

## Words on screen

- New: "Not sent: 200 letters at most."
- Unchanged words, now also spoken on iPhone: "Not added: 200 letters at most."

## Tests run

- Phone kit whole (`packages/ui-native`): `Test Files  35 passed (35)`, `Tests  1531 passed (1531)`.
- Phone app whole (`apps/mobile`), once, with nothing beside it: `Test Files  194 passed (194)`, `Tests  3143 passed | 2 skipped (3145)`.
- Types (`typecheck`, both packages): exit 0.
- Lint (`lint`, both packages): exit 0.
- Red without the change (the three source files put back to 5c24ce914):
  - kit table: `Tests  11 failed | 87 passed (98)`.
  - app files matching `links.test` and `links-sheet`: `Tests  17 failed | 175 passed (192)`.
  - New tests that were green there are cases that were right before and must stay right.

Older tests: none removed or changed; one import line grew.

The mixed texts are in `links.test.ts`, "mixed texts": 20,000 texts from a fixed start, measured against the rule the app had before the box. This is a new generator of the same kind as the check's, not the check's own, which is not in the repository. It places raw letters in a host before its first dot only.

No database test, no workflow run.

## "Done when", line by line

- Major 1 closed with tests: done for the cases the check's lines cover. What they do not cover is a row, see below.
- Major 2 closed with tests: done.
- Older A closed with tests: done.
- Minors closed or rows: 1 and 2 closed, 3 and 4 rows.
- Counts here: done.
- Changed words listed: done.
- Pushed: yes.
- No test still running: yes.

## Known limits

- An address still ends at raw letters of a script without spaces when they are in a part of a host after its first dot and follow other letters (also after "www."), or in a path or query after a sign other than "/", "=", "-", "_", or straight after a letter. The rest is then asked as words. This is the row for major 1.
- A question written straight after a deeper slash goes with the address, as on main (the check's stated price).
- The limit at Send counts as the field already does: a later address counts even if it is not one that would be asked.
- Nothing was tried on a phone or simulator, or with a real screen reader.

## What is left

- The rows in `docs/OPEN-ITEMS.md`. Row #8 of pui05 stays as it was.

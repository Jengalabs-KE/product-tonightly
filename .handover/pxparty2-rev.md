# pxparty2-rev: review of the open web page of a party guest, round 1

Status: finished

Ran as: the model and effort the brief names (effort high). The model's name is not written here, because the repository names no tool. No helpers were started.

## What changed

- `.review/pxparty2-r1.md` (new): the report. Reviewed commit 27615bc71. Blockers 0, majors 3, minors 9. May it land: no.
- This file. No code was changed.

The address was safe in every case tried. The three majors are sentences that are not true in some states: a party called full when its link is off, "only for guests who say they're coming" when Maybe gets the address too, and the host told that guests answer from a link that is off.

## Tests run

- Whole web app, once: `Test Files  233 passed (233)` / `Tests  3176 passed (3176)`
- Types: `types exit 0`. Lint, the party folder: `lint exit 0`.
- First screens: `Budget kept.` / `size exit 0`; `ok   /party/abcdefgh12: 225.4 KB of 300.0 KB`
- The new test file alone, 10 times: 6 times `Tests  62 passed (62)`, 4 times `Tests  1 failed | 61 passed (62)`. One new test fails now and then (finding 4). With a longer wait, tried in a copy: 12 of 12 green.
- 38 changes taken out one at a time: 31 red, 7 not (finding 12).
- A real browser with a built site and a made-up server: the table is in the report.
- No workflow and no database test was run.

## Done when

- The report is pushed: yes.
- No test runs any more: yes. Everything that was started has ended.

## Known limits

- The server was made up from the API's code; the real one was not run.
- One browser only. No phone.

## What is left

- Round 2, after the three majors and finding 4 are fixed.
- The orchestrator adds the ready rows to `docs/OPEN-ITEMS.md` for what stays open.

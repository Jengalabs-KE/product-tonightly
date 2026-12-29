# pxrows3

Status: finished

Model and effort: as set in the brief (effort: medium). Not named here, as the repository is public and names no AI tool.
Started from main at db6d0bc89. Main had not moved at the last fetch. No database step. No GitHub Actions.

## What changed (a commit for each group)

**1. Tilly, "pxaiyes round 1"**

| Row | Change | Test |
| --- | --- | --- |
| #1 | The answer about Tilly is looked up again just before each web step (`stopWeb`). After a no, or when it cannot be read, nothing is searched and the words and what was read from them are not kept. | `said-no.test.ts`, "stops the web search, and the words are not kept" |
| #2 | The wait for an answer that is being saved is limited to 3 seconds, then it counts as "cannot be read". | `said-no.test.ts`, "an answer whose save does not finish…" |
| #3 | The website saves every "Not now" to Tilly. | `privacy-tilly.test.tsx`, "a page that still shows an older no…" |
| #5 | A refused question gets the error line alone, no `run` line. | `said-no.test.ts`, `pause.test.ts` |
| #6 | The line under "Privacy and consents" names Tilly. | `consents.test.ts` |

**2. Tilly on the phone**

- A withdrawal stops the question that is on its way, on the Ask page and on the sheet, from the tap on.
- The sheet shows the server's own message. Its own words stay for a cut, slow or failed connection.
- Tests: `tillyStopsRunning.test.tsx` (3).

**3. "pxrows2 round 3" #1 to #4, "saved account"**

- The offline line shows only when the read itself failed (`tillyLate.test.tsx`).
- A question waiting on the sheet goes back into the field when the connection goes (`tillyLate.test.tsx`).
- A renewal compares with the stored person, and the copy on the phone is written again when it changed meanwhile. A change being written when somebody else signs in is dropped (`session.test.ts`, 3).

**4. "pxneeds round 2" #1 and #2**

- An open terms note on a web invite page counts like a missing name (`follow.test.tsx`).
- The phone does not open the terms or name step again on top of itself (`arrival.test.tsx`).
- `Gate.tsx`, `NameGate.tsx` and the API's terms routes were not touched.

**5. "pxrows round 2" #1 to #4 and #6** (`pxrows.test.tsx`, 5 new)

- After three overtaken reads the last one judges the change; the page keeps the newer copy.
- A vote sent after waiting counts as a saved change.
- Totals and time answers that cannot be read keep what was held.
- A refused vote is taken out of the kept copy also when its page has gone.
- A plan that is not the person's any more drops its copy, and the page says it isn't open to them.

## Older tests changed, each because the behaviour asked for changed

- `said-no.test.ts` (two places) and `pause.test.ts`: a refusal is now the error line alone.
- `consents.test.ts`: a second "Not now" to Tilly is now recorded.
- `pxrows.test.tsx`, "a plan that keeps being changed…": the call now hands back the last read in place of nothing. The check of what the page shows is the same.
- None skipped or taken out.

## Red without its change

Each new test was run with its source change taken out and went red. Two only guard and were green before: "is offered it once nothing is left to answer", and the existing Tilly cases.

## Tests run

The API tests ran on the local database stack (Postgres 17 image), 169 migrations.

    phone, the whole app                Test Files  193 passed (193)   Tests  3047 passed | 2 skipped (3049)
    web, the whole app                  Test Files  231 passed (231)   Tests  3060 passed (3060)
    services/agents, all                Test Files  61 passed (61)     Tests  2897 passed (2897)
    API, ask module                     Test Files  20 passed (20)     Tests  191 passed (191)
    API, consents module                Test Files  1 passed (1)       Tests  31 passed (31)
    API, neighbours of /ask, routes,
      coverage                          Test Files  12 passed (12)     Tests  172 passed (172)
    types: api, agents, web, phone      exit 0
    lint: api, agents, web, phone       exit 0

The phone run came before the web run, not beside it. After it, one unused line was removed from
`tillyStopsRunning.test.tsx` (lint), and that file ran again: Tests 3 passed (3).

A first phone run was cut off by a time limit of the shell and showed one red snapshot ("Event: a snapshot in each
theme"). In the full run it passed.

## Done when

- Every row closed with its test, or named as left: yes. 18 rows are out of `docs/OPEN-ITEMS.md`.
- Counts in the hand-over: above.
- Pushed, and no test running: yes.

## Left, as the brief says

- "pxaiyes round 1" #4 and #7, "pxaiyes, the website never asks", "pxrows2 round 3" #5: the owner's choice or tied to it.
- "pxneeds round 2" #3.
- WhatsApp ("pxrows round 2" #5, "pxaiyes, WhatsApp words") and the microphone.

## Known limits

- Nothing was looked at on a phone, a simulator or a browser.
- A no that arrives after a web search has set out does not stop that search.
- The web page sizes ("first screens") were not measured again.
- The assigned branch's name does not follow the naming rule in the repository's rules file. Rename when landing.
- `STATUS.md` was not touched: the orchestrator lands the work.

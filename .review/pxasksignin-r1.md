Round: 1
Findings: 6
Blockers: 0
Majors: 2
Minors: 4
Tests: pass

Reviewed: `origin/claude/pxasksignin-visibility-v8fx8p` at `8c2550467`, merged locally with `origin/main` at `06399e11c` (clean merge, not pushed).
Reviewer: a fresh session that did not build this.

## The musts

| Must | Result |
|---|---|
| A signed-in question counts on their account and uses their saved allergies and diet | **Met.** Tried on the real API code and a real database, with made-up people (below). |
| No one is ever treated as another person | **Met.** Account changes and sign-outs in another tab, during an Ask and during a renewal, never showed one person's answer to the other. |
| A visitor or an ended sign-in still gets an answer under the visitor limit | **Not met.** An ended sign-in gets no answer (finding 1). Visitors whose browser blocks storage share one limit (finding 2). |
| No sign-in token leaks to a log, cache or another site | **Met.** See "Token check". |

## Findings

1. [major] `apps/web/app/(consumer)/ask/AskAnswer.tsx:66,68,132,135` and `apps/web/src/consumer/lib/ask.ts:277`. **An ended sign-in gets no answer.** The page says "Your sign-in has ended... Sign in again to ask" and offers only that button. The must says the person still gets an answer under the visitor limit. The builder chose this on purpose, so that nobody gets an answer without their allergies and is not told. That worry is right, but the page does not hold to it either: open the page again, or ask anything else, and the same person gets a visitor's answer with no word about allergies. The same happens at once when the sign-in passed its own end date before the page opened. So the first try gives a warning and no answer, and the next gives an answer and no warning. Seen in all three cases with made-up sessions. Fix: when a sign-in has ended, ask as a visitor (device number, no token) and show the answer under a clear notice: "Your sign-in has ended. This answer does not use your saved allergies or diet. Sign in again." Keep the button. Keep a small mark in the browser that a sign-in ended, so the notice also shows after a reload, and clear it on sign-in and on a chosen sign-out. Test all three cases.
2. [major] `apps/web/app/(consumer)/ask/AskAnswer.tsx:137`, with `apps/web/src/consumer/session/SessionProvider.tsx:72`. **Visitors whose browser blocks site storage all share one daily limit.** `deviceId()` then gives the same fixed text to everyone, and Ask now sends it as the device number. The API counts visitors by device number, so these people share 10 Asks a day between them, everywhere. Once those are used, the rest get "today's Asks used" on their first question. On main each address had its own 10. Tried on the API: with the fixed number and a new address each time, 10 answers and then the limit; with no device number, a new address was answered. Fix: send no device number when there is no real one, so the API falls back to the address. Add a test with storage blocked.
3. [minor] `apps/web/app/(consumer)/ask/AskAnswer.tsx:134-135`, `apps/web/src/consumer/lib/ask.ts:277`. **A brief fault is shown as an ended sign-in.** When the renewal call fails for a passing reason (for example 503), the session provider keeps the sign-in on purpose and hands back the old token. Ask sends it, gets 401, and says the sign-in has ended. It has not. A device clock that runs slow can lead to the same 401. Pressing "Sign in again" then signs the person out for real and clears what this browser kept for them. Fix: if the token is past its end after a renewal try, show "Tilly can't answer right now. Try again in a moment." On a 401 for a token that looked fresh, renew once and ask once more before saying it has ended.
4. [minor] `apps/web/app/(consumer)/ask/AskAnswer.tsx:109`. The visitor's kept answer (5 minutes, in memory) is not cleared when a session ends, though `forgetBrowser()` clears everything else kept in the browser. It holds no saved needs and shows only for the same words in the same tab, so little can go wrong. Fix: clear it on sign-in and sign-out.
5. [minor] `apps/web/src/consumer/lib/ask.ts:277-279`. A suspended account gets 403, and the page says "Try again in a moment", which will never help. Fix: show the API's own plain message for a 403.
6. [minor] `apps/web/test/ask-signed-in.test.tsx`. No test covers an account change or a sign-out while an Ask or a renewal is on its way, blocked storage, or a renewal that fails for a passing reason. The first two work today; a must this important should be held by a test. Fix: add them with findings 1 to 3.

## Older fault, not from this branch and not counted above

`services/agents/src/finder/router.ts:1186` (`answerKey`). The answer cache is keyed on diet, allergies, alcohol, age and budget, but not on the saved "can't travel to" areas. A person with such an area can be given an answer first made for someone without one. Tried with made-up data: a fresh answer carried the "area not confirmed" caution; the cached one did not. The code that leaves out places in those areas is skipped in the same way. Diet and allergies are keyed and were right in the same test. The phone has this today; this branch brings it to signed-in people on the web. I would rate it major. It needs its own small task: add the sorted area ids to the key, with a test.

## What was tried

**API and database.** All 132 migrations on a throwaway Postgres 16, with small stand-ins for the hosted sign-in, storage and realtime parts. One browser and one address, three askers, the same question:

| Asker | Asks left | Cards | Needs used |
|---|---|---|---|
| Visitor | 9 of 10 | 4 | none |
| Person A (nuts, halal; consent given) | 19 of 20 | 1 | nuts and halal |
| Person B (nothing saved) | 19 of 20 | 4 | none |

Each account counted 1. After A's session was ended on the server, A's token got 401 and nothing more was counted.

**Mounted page, made-up sessions.** Account changed in another tab during an Ask: only the new person's answer shows. Account changed during a renewal: one Ask, with the new person's token. Signed out in another tab during an Ask: the late answer is not shown.

**Token check.** The token goes only in the `Authorization` header to the API address set at build time. It is not in the web address, the page, the kept answer or any log call on this path. The request is `no-store`, and so are the API's replies, 401 included. The page's security policy limits calls to our own site, the API, map tiles and storage. The API allows our web address with the three headers this call needs, and gave no permission to another site.

## Worth knowing

A web visitor is now counted per browser, with the API's higher limit per address (200 a day) behind it, as on the phone. On main it was 10 per address. This is the API's own design and visitors never start a paid search, but it is a change for the web.

## Tests

- Diff tests with the files beside them (ask-signed-in, ask-page, ask-tilly, plus, consumer, lib): `Test Files  6 passed (6)`, `Tests  263 passed (263)`.
- Saved limits in answers (`services/agents/test/limits-pt38.test.ts`): `Test Files  1 passed (1)`, `Tests  14 passed (14)`.
- Typecheck of `apps/web`: pass. Lint of the changed Ask, Plus and test files: pass.
- First-screen check: pass. `First screens: 61 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.9 KB.`
- Ask module database tests, extra to the brief: `Test Files  1 failed | 8 passed (9)`, `Tests  1 failed | 90 passed (91)`. The failure is `level1.test.ts`, "with every free host at its limit". It uses no web code, and this branch changes nothing in `apps/api`, `services` or `packages`, so main holds the same code. I did not look for its cause.
- Not run: the full suite, the browser (Playwright) tests, and any look check in a real browser. The database was a stand-in, not the project's own Docker one.

Verdict: fix needed (findings 1 and 2)

# pxL1: a person's last word about Tilly, short check of the repair after round 5, the last

Reviewed commit: `9984ea262`, against `1a4dec989` and `main` at `14a90f3ab`. That `main` is contained in it, and the join has no clash.
Blockers: 0
Majors: 0
Minors: 6
Tests: pass (one older test fails on its date, on `main` too: see Tests)
Verdict: may it land: **yes**. Release the API first, then the website.

The checker did not write the code and changed none. Made-up data only. This repository is public, so open privacy points stand here by page and severity only. The orchestrator has the detail.

## In short

- Both majors of round 5 are closed, by their own triggers and in near forms, in a real browser and at random.
- In 72,000 random days no question went out after a no that the page could have known of, or after a no that was saved.
- No yes is lost for good. No person is asked again and again.
- The page never hangs. The first question after a page load goes out about a quarter of a second later than before.
- The consent words are the same bytes as on `main`.

## 1. The two majors of round 5, in a real browser

Chromium, the built web app, and a stand-in for the API that follows the route's own rule.

| What | Now | Code before |
| --- | --- | --- |
| Major 1: the no slow or lost, a tab opened at once or later, with the storage full in three ways, once filled to the last byte (12 walks) | 12 right | 9 of 9 wrong |
| Major 1, near forms: a third tab after the first has closed; a yes in the new tab, which then holds everywhere; a hanging line; a visitor, with storage full and with none; a page load at that moment (6) | 6 right | 3 of 6 wrong |
| Major 2: the no slow or lost, a yes on the phone before, between, after, and before and after (8) | 8 right | 3 wrong: a lost no with a yes on the phone before, between, or before and after |
| Major 2, near form: two browsers with a lost no each (1) | Right: each goes over a yes once, and the next yes holds on both | Right |
| The API's own no brings the card back (minor 1 of round 5) | 1 tap | 2 taps |

Major 2, as the person sees it: "Off, not saved yet. ..." with the sentence about the other device. When the line is back the no is saved, once, and the page says "Off now." A yes on the phone after that stands.

The checker's stand-in first let a "lost" reply hang in place of failing. Those walks were played again. The early ones showed that a hanging line is also right: the no goes again after the 15 seconds the page allows.

## 2. At random, the checker's own model

The real code runs in each tab. One to three browsers, tabs that open, close, load slowly or sleep, slow, lost and hanging saves, and an old phone app. 3,000 days in each of 24 set-ups, 72,000 in all.

| Counted | Now, 72,000 days | Code before, 24,000 days |
| --- | --- | --- |
| A question after a no that the page could have known of | 0 | 12 set-ups of 24 wrong. The worst, made for major 1: 69 of 1,000 days |
| A question after a no that was saved | 0 | 0 |
| A yes asked for again and again | 0 | 0 |
| A lost no that was never sent again | 4 days | 71 days, in 21 of the 24 set-ups |
| One no that lay over two later yeses | 23 days | 2 days |

- The first two rows are for answers given on the website. An old phone app whose answer is slow is left out of the table: 67 of 3,000 days wrong now, 84 before. That is the row about the phone, on `main` too.
- On 8 days two browsers used in turn were each asked more than once, within ten minutes of a no. After that it holds, also after a reload and in a new tab. The code before did the same.
- Last two rows: minor 1. In those days the person is asked once more, or the no had not reached the account.

## 3. A tab that is alone, and a browser without the way tabs talk

From the page load to the question, six loads each (the visitor five), nothing else running:

| | Now | Before | More |
| --- | --- | --- | --- |
| Signed in, one tab | 507 to 568 ms | 279 to 314 ms | about 240 ms |
| A visitor with a kept yes | 446 to 486 ms | 182 to 196 ms | about 275 ms |
| No way for tabs to talk | 289 to 325 ms | 258 to 302 ms | about 25 ms |

All within the half second. The page never hung. In a browser that refuses the way tabs talk, in place of not having it, the page shows an error: minor 2, and the same before this change.

## 4. The sentences

| Sentence | So? |
| --- | --- |
| "There is also a yes from another device. Answer here if you want to change it." | Yes, in every walk and in 23 set-ups of 24. In the last, with full storage in a browser without the way tabs talk, 2 of 3,000 days not: minor 3, before this change too |
| "Off, not saved yet. No AI service gets your questions from this browser. ..." | Yes, but for the limits in minor 1 |
| "Off now." | Yes: only once the account has the no |
| The mended sentence in `.handover/pxL1-fix4.md` | Yes |
| The note at the top of `tillyAnswer.ts`, "It may lie over a later yes once", and "about 1 day in 65,000" in `docs/OPEN-ITEMS.md` | Nearly: minor 4 |

The consent words: title, text, both buttons and the line after a no are the same bytes as before, as on `main`, and as in the phone's file. Each stands word for word in `docs/legal/07-consent-wording.md`.

## 5. Tests that turn red

17 pieces were taken out one at a time, beside a control that stayed green. 15 turn a test red. Two do not: minor 5.

## Findings

| # | Severity | Where | What | On `main` too |
| --- | --- | --- | --- | --- |
| 1 | minor, privacy | Ask page and `/me/privacy` | The known limits of the hand-over, and one more of the same kind. The detail is with the orchestrator. Rarer than before this change in every form but one: a no lies over two later yeses on about 1 day in 3,000, before on about 1 in 12,000. That follows from the decided rule that a lost no is always sent again. The person is asked once more | Yes, and wider: the Ask page there does not ask at all |
| 2 | minor | `tillyAnswer.ts`, `const tabs` | A browser may refuse `BroadcastChannel` with an error, as it may refuse storage. Then the Ask page shows "Something went wrong" and no question can be asked. Nothing leaves. Played in Chromium with the refusal made up; not seen in another browser. Fix: make it inside `try`, and take `null` when it fails. Tried on the file alone: it loads, and the look is over at once | No. It came before this change, with `pxL1-fix4` |
| 3 | minor | `/me/privacy` | In full storage and a browser without `BroadcastChannel` at all, the "another device" may be another tab of this browser | No. It came before this change |
| 4 | minor, words | `tillyAnswer.ts`, lines 16 and 17; the row "pxL1-fix5, known limits" | "Once" is the rule, with a rare exception that the hand-over names and the note does not. The rate holds for the builder's random days; the checker's harder ones gave about 1 in 2,700 | - |
| 5 | minor, tests | `tilly-answer.test.ts` | No test turns red without the end of the look in a browser that has no `BroadcastChannel`, nor when the mark "went over" is dropped at the next look. Both work: seen in the real browser, and at random (one more wrong day in 3,000 without the mark) | - |
| 6 | minor | Ask page | With storage quite full, a reload loses the question that waits, and the page says so. No question is sent | Not looked at |

Why minor 1 is not a major: at that moment neither the account nor any page that can reply holds the no, so this page cannot know of it. The code before let out the same questions and more.

## Tests

Tests: pass

The website, all tests that use the changed files, without the random days:

```
 Test Files  1 failed | 86 passed (87)
      Tests  1 failed | 1874 passed (1875)
```

The one that fails is `consumer.test.ts:166`. It expects a date without its year, and the year has changed. It fails on the code before as well, and has a row.

The builder's random days, 3,000 in each of 11 set-ups:

```
 Test Files  1 passed (1)
      Tests  11 passed (11)
```

The contracts, and the size with a fresh build:

```
 Test Files  30 passed (30)
      Tests  379 passed (379)
First screens: 67 measured, 0 over 300.0 KB; biggest /takes at 295.0 KB.
```

Lint of the changed files: no errors. Types: checked by the build. The checker's own walks and random days are not part of "pass".

## Not checked

- The API on a database: no file of the API, the contracts or the database differs from `1a4dec989`.
- The rest of the web suite, and the phone.
- The browser walks with the real API. They used a stand-in.
- Browsers other than Chromium, a real phone, a screen reader.
- `main` was read, not run.
- Nilay's yes to list 179, which the hand-over asks to confirm before landing. Nothing in the repository shows it.

## Ready rows for `docs/OPEN-ITEMS.md`

The first takes the place of the row "pxL1-fix5, known limits".

```
| pxL1-fix5, known limits | `.handover/pxL1-fix5.md`; `.review/pxL1-r6.md`; Ask page and `/me/privacy` of the website | Small privacy points in rare cases (between 1 day in 2,700 and 1 in 65,000 of random days made to be hard, and browser states that random days cannot play). The detail is with the orchestrator. | minor |
| pxL1 round 6, #2 | `.review/pxL1-r6.md`; apps/web/src/consumer/me/tillyAnswer.ts (`const tabs`) | A browser that refuses `BroadcastChannel` gets an error in place of the Ask page. Make it inside `try`, with `null` when it fails, and add a test. | minor, small fix |
| pxL1 round 6, #3 | `.review/pxL1-r6.md`; `/me/privacy` of the website | In an old browser with full storage, "another device" may be another tab of the same browser. | low |
| pxL1 round 6, #4 and #5 | `.review/pxL1-r6.md`; apps/web/src/consumer/me/tillyAnswer.ts; apps/web/test/tilly-answer.test.ts | The note at the top says "once"; name the rare exception. Add two tests: no `BroadcastChannel` at all, and a no that went over a yes keeps its mark at the next look. | minor, words and tests |
| pxL1 round 6, #6 | `.review/pxL1-r6.md`; apps/web/src/consumer/lib/askHold.ts | With storage full, a reload of the Ask page loses the question that waits. The page says so. | low |
```

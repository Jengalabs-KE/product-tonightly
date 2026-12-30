# pxL1: the website asks before the first question goes to Tilly, check round 3 of 4

Reviewed commit: `36ac58026` (code tip `0312dd5e7`), against `bcf64e87d` and `main` at `c4c1100f9`, which is in the branch. `main` moved to `f6747b16b` during the check: the join has no clash and changes no file of the website.
Blockers: 0
Majors: 2 (1 is on `main` too in effect, 1 is new with this repair)
Minors: 4
Tests: pass
Verdict: may it land: **no**, not before majors 1 and 2 are put right. Both are small, and a fix for major 1 was tried and holds.

The checker did not write the code and changed none. Made-up data only. The API was a stand-in that wrote down every request. This repository is public, so open privacy points stand here by page and severity only. The orchestrator has the detail.

## In short

- All eight minors and both majors of round 2 are closed by their own triggers, and in near forms.
- The gate holds: 72 walks, eight ways in and nine people, 0 wrong.
- One special case of saving an answer does not hold (major 1).
- One page can say something about an answer that has stopped being true (major 2).
- On a shared computer nobody sees another person's words on a page, in a field, in an address, after Back or after a reload. One small point is left (minor 1).
- 67 first screens, 0 over 300 KB.

## 1. The findings of round 2

| Round 2 | Tried now | Now |
| --- | --- | --- |
| Major 1, Ask page | Its own trigger, at a page load, and with the Privacy page open beside, in a real browser: 0 sent. At random over three tabs, all inside the time limit: not once by the way of round 2 | Closed as it was. **A near form is open: major 1** |
| Major 2, Privacy page | The connection comes back; another tab saves it; the answers could not be loaded before. The line goes by itself each time | Closed |
| Minor 1, no scripts | Home and Ask, 320 and 1280, light and dark: dark text on white, light text on dark, no sideways scroll | Closed |
| Minor 2, typing on a slow line | The Ask field, the bar, the home page, each reply 1.5 s late: every letter is kept, with the focus | Closed |
| Minor 3, a save with no reply | The card says so after 15.4 s. The switch is free again after 15.1 s. A "Not now" takes 0.05 s | Closed. **What the Privacy page says then: major 2** |
| Minor 4, tests | Trying again when the connection is back, and the focus at an error: both red when taken out | Closed |
| Minor 5, Ask page | 89 requests with all their headers, a link with words, a number and words, the words twice | Closed. See minor 1 |
| Minor 6, Ask page | Its person comes back, somebody else signs in here or in another tab, Back, reload, "Delete it" | Closed |
| Minor 7, sign-out | What stays has no name and no account number, is not sent for anybody else, and is saved when its person is back | Closed |
| Minor 8, read out | The line is there when the card comes while somebody types, in all three fields | Closed |

## 2. The race

By the person's last word as the only judge. An open privacy point, so page and severity only: major 1.

## 3. A shared computer

| Case | Another person sees |
| --- | --- |
| The sign-in ends by itself, then sign-in page, Back, reload | "A question to Tilly waits here", no word of it |
| The same, then somebody else signs in, reload, Back again and again | Nothing. 0 questions sent as theirs. It is gone from the tab |
| A chosen sign-out, then Back again and again | Nothing |
| A second tab still open on the question while somebody else signs in | Nothing |
| "Delete it", and a reload | Nothing |
| The browser's own memory of a page for Back | The Ask page is never kept there |
| The page's source, asked for again | Nothing |

## 4. Addresses

No address and no header held a word of a question, also not one that loads ahead. The only one is the first address of a link that brings its words, as the hand-over of round 1 says.

## 5. The gate again

Eight ways in (Ask page, bar, home, not-found, chip, link, reload, back), nine people (visitor: no answer, a no, a yes to older words, a yes; member: the same four, and a no that was not saved).

`gate: 72 right, 0 wrong; the card came in 56`

Before an answer: 0 sent. After a yes: once. After a no: 0, also after a reload, and the words are gone.

## 6. The words

| Sentence | So? |
| --- | --- |
| "It waits for the person who asked it. Sign in as that person to see it." | Yes |
| "If somebody else signs in, it is deleted." | Yes, also from another tab |
| "The question is deleted." | Yes |
| "Your question to Tilly waits. There is a choice for you below the Ask field." | Yes |
| "We couldn't confirm that your answer was saved." | Yes |
| "Off, not saved yet. No AI service gets your questions from this browser. ..." | Yes. No other page of the website sends words to one |
| `/privacy/app`: "... that no stays in this browser after you sign out, without your name or your account number, until it is saved." | Yes |
| `/privacy`, `/privacy/app`, the legal text, row 18: the rest | Unchanged since round 2, and so |
| `/me/privacy`, after a save with no reply in time | **No**: major 2 |

A no is never harder than a yes: the same size, colour and number of taps.

## 7. Consent words, version and the server's lock

Title, text, both buttons and the line after a no: the same bytes on the website, on the phone and in `docs/legal/07-consent-wording.md` (text: 473 bytes). The version is the same on the website and the phone. The lock, the consents, the phone's Ask and the legal wording have not changed by one byte since round 2.

## Findings

### Major

| # | Where | Trigger | Smallest fix | Tried | On `main` too |
| --- | --- | --- | --- | --- | --- |
| 1 | The Ask page and the Privacy page of the website | An open privacy point: page and severity only | The orchestrator has it. Three small pieces in one file | Yes. In a real browser: wrong in 3 of 3 walks before, right in 3 of 3 after. At random, 2,700 rounds: 0 wrong. The older tests of Ask and Privacy stay green (171) | Yes in effect, by reading: answers are not put in order there at all |
| 2 | `/me/privacy`: `PrivacyConsents.tsx:96`, `useAnswers.ts:77-92` | A save gets no reply inside the new time limit. The page says "That didn't work on our side" and still "You haven't answered yet, so we ask you before your first question". If the answer is saved a moment later, both are not so, and the switch stays wrong until a reload | Say what the card says: "We couldn't confirm that your answer was saved." Read the answers again when the late reply comes | The trigger: yes, in a real browser. The fix: no | No: the limit is new |

Major 2 is one by the brief's rule, as a sentence is not so. The answer that counts is the one the person gave.

### Minor

| # | Where | Trigger | Smallest fix | Tried | On `main` too |
| --- | --- | --- | --- | --- | --- |
| 1 | Ask page, a link that brings its words | An open privacy point: page and severity only | The orchestrator has it | No | Yes, and more there |
| 2 | `tillyAnswer.ts:119` | A test gap: the second look for a waiting no can be taken out and all 180 tests stay green | One test | Taken out | No |
| 3 | `/privacy` and `/privacy/app`, the list of what the browser keeps | It names what was typed "before you sign in". A question asked while signed in is held in the tab too, until it is closed or the person signs out | A few words in both lists. The owner's words | No | No |
| 4 | `tillyAnswer.ts:10` | The comment says more than the code does. Goes with major 1 | Put right with it | No | No |

## Tests

Tests: pass

Whole web app, once, in two halves side by side:

```
 Test Files  129 passed (129)
      Tests  1616 passed (1616)
 Test Files  128 passed (128)
      Tests  1857 passed (1857)
First screens: 67 measured, 0 over 300.0 KB; biggest /me/privacy at 297.4 KB.
```

Together 257 files and 3473 tests, as the hand-over says. The site's test of the app notice:

```
# tests 30
# pass 30
# fail 0
```

Types and lint of the web app: no errors.

The checker's own tests are not part of "pass": they are red on this commit because of major 1, and green with the fix that was tried.

**Taken out, one at a time**, on seven files. Control: 180 passed. 31 pieces: 28 turn a test red. Of the other three, two stand in for each other (both out: 3 red), and one is minor 2.

**Older tests:** the changes since round 2 and against `main` read line by line. They changed only where the behaviour was decided anew. None is weaker.

## Not checked

- The API's Ask tests: the database they need could not be started here. No file of the API changed since round 2, where they passed (203).
- The browser walks with the real API. They used a stand-in that puts answers in the order they are written, as the real one does.
- The size check on the join with the newest `main`: it changes no file of the website.
- `main` itself was read for major 1, not run.
- A real phone, a real screen reader, browsers other than Chromium.
- The browser flows that the hand-over lists as not run.

## Ready rows for `docs/OPEN-ITEMS.md`

Majors 1 and 2 need no row: they are put right before landing. Minor 4 goes with major 1.

```
| pxL1 round 3, #1 | `.review/pxL1-r3.md`; Ask page of the website | A small privacy point, on `main` too; the detail is with the orchestrator. | minor |
| pxL1 round 3, #2 | `.review/pxL1-r3.md`; apps/web/src/consumer/me/tillyAnswer.ts:119 | No test turns red when the second look for a waiting no is taken out. Add one. | minor |
| pxL1 round 3, #3 | `.review/pxL1-r3.md`; apps/web/app/(consumer)/privacy/page.tsx:26; apps/site/src/pages/privacy/app.astro:163 | The list of what the browser keeps names what was typed before signing in. A question to Tilly asked while signed in is held in the tab too. Add it to both lists. | minor, the owner's words |
```

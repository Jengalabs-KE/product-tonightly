# pxL1: the website asks before the first question goes to Tilly, check round 2

Reviewed commit: `bcf64e87d` (code tip `b6bf77006`), against `71a9c0321` and `main`. `main` was `73f414ba8`, which is in the branch already, and moved to `c4c1100f9` during the check. That join was checked too.
Blockers: 0
Majors: 2 (both new with this repair)
Minors: 8 (6 new, 2 on `main` too)
Tests: pass
Verdict: may it land: **no**, not before majors 1 and 2 are put right. Both are small.

The checker did not write the code and changed none. Made-up data only, on a local throw-away database. The outside AI service was a stand-in that wrote down what reached it. This repository is public, so open privacy points stand here by page and severity only. The orchestrator has the detail.

## In short

- The words of the notices about a plan link are true. Major 1 of round 1 is closed.
- 72 walks: no question was sent before a yes or after a no. Nothing reached the outside service that should not.
- One special case on the Ask page does not hold (major 1). It came in with the repair of round 1's minor 4. No outside service gets anything in it.
- On the Privacy page one new line can stay after it has stopped being true (major 2).
- No page is over 300 KB, also on the join with today's `main`.

## 1. The findings of round 1

| Round 1 | Its own trigger | Near forms tried | Now |
| --- | --- | --- | --- |
| Major 1, the words | Both notices, the legal text and row 18 read against the page | Guest, signed in with a no, signed in and no guest there | Closed |
| Minor 1, the end date | The question waits after 3 loads, and goes once after signing in again | The API refuses the sign-in; it ends on another page; signed out in another tab; another person comes | Closed. One small point: minor 6 |
| Minor 2, an unknown number | The line is there | A new tab; a long number; two numbers; the 11th question pushes out the first | Closed. Nothing is said after a "Not now": right |
| Minor 3, no scripts | The line is there on the Ask page | Home, not-found, the bar, 320 and 1280 wide, light and dark | **Open on the home page**: minor 1 |
| Minor 4, a no that was not saved | Tried again when a page opens and at the next question; shown on the Privacy page | A newer yes elsewhere; two tabs; late, broken and empty replies | Closed as it was. **It brings majors 1 and 2** |
| Minor 5, the test gap | The question put in the address again: 33 tests red | | Closed |
| Minor 6, the focus | The card comes while the person types: the field keeps the focus and the letters | A slow line, typing before the page has changed: both fields | **Open on a slow line**: minor 2 |
| Minor 7, after Allow | The focus is on Tilly's line, and on the answer later | After "Ask without signing in": on the card's title | Closed |
| Minor 8 | A row | | Fine |
| Minor 9, 320 x 568 | Both buttons end at 488, the bar starts at 507 | 360 x 640; the card after a sign-in that has ended; the card with an error | Closed. With an error the card is taller than the screen, and both buttons are one scroll away together |

## 2. The words, sentence by sentence

Read: `/privacy`, `/privacy/app`, `docs/legal/01-privacy-notice.md`, row 18, the lines on `/me/privacy`. The support page, the questions page and the shop texts say nothing about when Tilly asks on the website.

| Sentence | So? |
| --- | --- |
| The website asks before the first question, and it waits | Yes, on all eight ways in, signed in and not |
| Until a yes, no AI provider gets the question | Yes |
| Not signed in: fixed rules only | Yes |
| After a no, Tilly does not answer you | Yes. The next question gets the card |
| A guest who is not signed in can ask on a plan link without being asked first | Yes, once they have said they are in |
| So can a signed-in person whose browser is a guest there, also after a no | Yes, tried with a saved no |
| Fixed rules answer there, and no AI provider gets the question | Yes: 0 calls, with a model switched on |
| Signed in and no guest there | No Ask field. "I'm in" leads to the plan in their account |
| "You haven't answered yet, so we ask you before your first question, except on a plan link." | Yes |
| "Off, not saved yet. ..." | At first yes. Later it can be wrong: major 2 |
| "Signing out clears your account's details from the browser." (`/privacy/app`) | Nearly: minor 7 |

## 3. The gate again

Eight ways in (Ask page, bar, home, not-found, chip, link, reload, back) and nine people (visitor: no answer, a no, a yes to older words, a yes; member: the same four, and a no that was not saved). 72 walks in a built web app with the real API.

| Case | What happened |
| --- | --- |
| The 56 walks without a yes to these words | The card came. Before the answer: 0 questions sent. After a yes: sent once. After a no: 0, also after a reload |
| The 16 walks with a yes | No card, sent once |
| A no that was not saved, and the server answers with an error, a wrong page, nothing, or not at all | 0 sent. The card. The no is kept |
| A no that was not saved, and the server is late | **Major 1** |
| Two tabs: a no in Privacy that fails, while the other tab waits for the server | 0 sent. The card. After a yes there: 1 |
| A newer yes from another device | Not written over. The card asks |
| The sign-in ends while the card is open, then "Allow" | 0 sent. Sign-in opens, and the question waits |

An address that brings its words: minor 5.

## 4. Keyboard, screen reader and 320 x 568

Checked at 320 x 568: title, Allow, Not now, in that order, with a visible outline. Escape is no yes. Both buttons are 124 x 44 and look alike. No sideways scroll. Read out as a region with a heading, the text and two buttons. The new line about a lost question is read out by itself.

## 5. The consent words and the server's lock

Title, text and the line after a no: the same bytes in `docs/legal/07-consent-wording.md`, the website and the phone (text: 473 bytes). Buttons and version: the same. Since `71a9c0321` nothing changed in the lock, the consents, the phone's Ask or the legal wording. Against `main` the lock differs by one comment and one more test.

## 6. Size

67 first screens, 0 over 300.0 KB. On this tip the biggest is `/activity` at 298.6 KB. On the join with today's `main` it is `/me/privacy` at 296.7 KB, as `main` made `/activity` and `/plans` smaller. The join has no clash.

## Findings

### Major

| # | Where | Trigger | Smallest fix | Tried | On `main` too |
| --- | --- | --- | --- | --- | --- |
| 1 | The Ask page of the website | An open privacy point: page and severity only | The orchestrator has it. Two lines in one file | Yes: 2 new tests are red before and green after, and the tests of Ask and Privacy stay green (126) | No, and not at `71a9c0321`: new with this repair |
| 2 | `/me/privacy`: `useAnswers.ts:49-58`, with `TermsLater.tsx:23` | A no was not saved, and the page stays open. The connection comes back and the no is saved. The page goes on saying "Off, not saved yet" and that other devices may not know. A reload puts it right | When the connection is back, let the Privacy page load its answers again after the save | No | No: the line is new |

Major 2 is one by the brief's rule, as a sentence is not so. It errs to the safe side: Tilly is off.

### Minor

| # | Where | Trigger | Smallest fix | Tried | On `main` too |
| --- | --- | --- | --- | --- | --- |
| 1 | Home page: `apps/web/src/consumer/consumer.css:85` | With no scripts, in light colours, the line "Tilly needs JavaScript" is white on white. The person sees an empty white strip. In dark colours it can be read | Give `.c-ask-off` the field's own text colour | No | No |
| 2 | `AskHeld.tsx:47`, `AskSend.tsx:11`, `TillyCard.tsx:35` | On a slow line (1.5 s) a person sends a question and types the next one before the page has changed. The letters are gone and the card takes the focus. True for the field on the page and the one in the bar. The question that was sent is safe | Keep what was typed since, and count it as typing | No | Yes in effect: there the whole page changed |
| 3 | The card: `apps/web/src/consumer/me/tillyAnswer.ts:85` | "Allow" is tapped and the server never replies. After 20 seconds both buttons are still off and nothing is said. A reload brings the card back | The same time limit as for reading | No | No |
| 4 | Tests | Three pieces can be taken out and no test turns red: trying again when the connection is back (`TermsLater.tsx:23`), and holding the question again at the end of a sign-in (`AskAnswer.tsx:187`, no longer needed), and the focus on the card when an error is said (`TillyCard.tsx:47`). A comment in `consentFlow.ts:113` still says that Tilly answers on the website before an answer | Two tests, one line less, one comment | Taken out | No |
| 5 | Ask page, a link that brings its words | An open privacy point: page and severity only | The orchestrator has it | No | Yes |
| 6 | Ask page, a computer that people share | An open privacy point: page and severity only | The orchestrator has it. The owner's choice | No | No |
| 7 | Sign-out, and the notice `/privacy/app` | An open privacy point: page and severity only | The orchestrator has it | No | No |
| 8 | Ask page | While the person types, nothing is read out to say that the card has come. The hand-over says so | A short line in the page's status area | No | No |

Told by the hand-over and not counted: a browser whose clock is behind can keep a no and never send it.

## Tests

Tests: pass

Whole web app on this tip, in two halves:

```
 Test Files  127 passed (127)
      Tests  1578 passed (1578)
 Test Files  126 passed (126)
      Tests  1846 passed (1846)
First screens: 67 measured, 0 over 300.0 KB; biggest /activity at 298.6 KB.
```

Together 253 files and 3424 tests, as the hand-over says.

Whole web app on the join with `main` at `c4c1100f9`, in two halves:

```
 Test Files  128 passed (128)
      Tests  1609 passed (1609)
 Test Files  128 passed (128)
      Tests  1825 passed (1825)
First screens: 67 measured, 0 over 300.0 KB; biggest /me/privacy at 296.7 KB.
```

The API's Ask tests, and the site's test of the app notice:

```
 Test Files  20 passed (20)
      Tests  203 passed (203)

# tests 30
# pass 30
# fail 0
```

**Taken out, one at a time**, on four files (97 tests). Control with nothing taken out: 97 passed.

| Taken out | Red |
| --- | --- |
| Minor 1: the question stays when a sign-in ends by itself | 2 |
| Minor 1: it is held again then | **0** (minor 4) |
| Minor 2: the line for an unknown number; not after a "Not now" | 1, 1 |
| Minor 3: the line without scripts | 1 |
| Minor 5: the words in the address | 33 |
| Minor 6: the field keeps the focus; the field it was sent from does not count | 1, 1 |
| Minor 7: the focus after Allow | 1 |
| Minor 9: the scroll; 44 high | 1, 1 |
| Minor 4: tried again when a page opens; at a question; when back online | 3, 2, **0** (minor 4) |
| Minor 4: a newer yes stands; not sent twice; not to somebody else; a yes waits | 1, 1, 1, 1 |
| Minor 4: the no holds in this browser | 7 |
| Minor 4: shown as off; shown when the answers cannot be loaded | 2, 1 |
| The sentence in the notices; the line on the Privacy page | 1, 1 |

One more piece was taken out and no test turned red: the card takes the focus again when an error is said on it. It works in the browser. It belongs with minor 4.

A first run of these, with three going at once, had one failure in the control too. It was thrown away. The control then passed 5 of 5 on a quieter machine. A test in these files can fail when the machine is very busy.

**Older tests:** the changes since `71a9c0321` read line by line. None is weaker. `browserKeys` now checks a chosen sign-out and an ended sign-in apart.

## Not checked

- A real phone and a real screen reader. Browsers other than Chromium.
- The browser flows that the hand-over lists as not run.
- Lint. Types were checked by the build only.
- The parties piece on the branch of `71a9c0321`. It is not part of this work.
- The join by the browser walks. They ran on the tip itself.

## Ready rows for `docs/OPEN-ITEMS.md`

Majors 1 and 2 need no row: they are put right before landing.

```
| pxL1 round 2, #1 | `.review/pxL1-r2.md`; apps/web/src/consumer/consumer.css:85 | With no scripts, the line "Tilly needs JavaScript" on the home page is white on white in light colours. Give it the field's text colour. | minor |
| pxL1 round 2, #2 | `.review/pxL1-r2.md`; apps/web/app/(consumer)/ask/AskHeld.tsx:47; apps/web/src/consumer/components/AskSend.tsx:11 | On a slow line, what a person types while the Ask page is still coming is lost, and the card takes the focus. | minor |
| pxL1 round 2, #3 | `.review/pxL1-r2.md`; apps/web/src/consumer/me/tillyAnswer.ts:85 | "Allow" with a server that never replies: both buttons stay off and nothing is said. Give the save a time limit. | minor |
| pxL1 round 2, #4 | `.review/pxL1-r2.md`; apps/web/src/consumer/session/TermsLater.tsx:23; apps/web/app/(consumer)/ask/AskAnswer.tsx:187; apps/web/src/consumer/me/consentFlow.ts:113 | No test for trying again when the connection is back, or for the focus on the card when an error is said (TillyCard.tsx:47). One line is no longer needed. One comment is out of date. | minor |
| pxL1 round 2, #5 | `.review/pxL1-r2.md`; Ask page of the website | A small privacy point, on `main` too; the detail is with the orchestrator. | minor |
| pxL1 round 2, #6 | `.review/pxL1-r2.md`; Ask page of the website | A small privacy point; the detail is with the orchestrator. | owner's choice |
| pxL1 round 2, #7 | `.review/pxL1-r2.md`; sign-out on the website; `/privacy/app` | A small privacy point; the detail is with the orchestrator. | minor |
| pxL1 round 2, #8 | `.review/pxL1-r2.md`; apps/web/app/(consumer)/ask/AskAnswer.tsx | While a person types, a screen reader is not told that Tilly's card has come. | minor |
```

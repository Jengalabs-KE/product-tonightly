# pxL1: the website asks before the first question goes to Tilly, check round 1

Reviewed commit: `71a9c0321`, against its starting point `ac1681562`. That was also the tip of `main` during the check. `main` has since moved to `73f414ba8` (see "Not checked").
Blockers: 0
Majors: 1 (new with this change; words only, no question leaves)
Minors: 9 (6 new, 3 on `main` too)
Tests: pass
Verdict: may it land: **no**, not before the words of major 1 are put right. The gate itself holds.

The checker did not write the code and changed none. Made-up data only, on a local throw-away database. Every outside service was a stand-in that wrote down what reached it. This repository is public, so open privacy points stand here by page and severity only. The orchestrator has the detail.

## In short

- **No word of a question reached an outside service, a log, a count or an address before a yes or after a no.** One known exception, for addresses only: a link that brings its words shows them in its first address to our own web server. The hand-over says so.
- A held question was sent once and never twice. In three cases it is lost without a word (minors 1, 2 and 3).
- The words are those of the document and of the phone, byte for byte.
- The server's own lock stands without the page.

## 1. Every way in, for every person

Eight ways: the field on the Ask page, the bar, the home page, the not-found page, a chip, a link with a question, a reload, the back button. Six people: a visitor, a visitor with a yes to older words, a member with no answer, with a no, with a yes to older words, with a yes. That is 48 walks in a built web app with the real API.

| Case | What happened |
| --- | --- |
| The 40 walks without a yes to these words | The card came. Before the yes: 0 questions sent, no word outside, in the logs or in an address. After the yes: sent once. |
| The 8 walks with a yes | Sent once, no card. |
| A visitor after a yes | Answered by our fixed rules. No word went outside. |
| A no | The question is dropped, and gone after a reload. The next question gets the card. |
| Double Enter, or a double click on Ask or on Allow | 1 question, 1 record. |
| The person leaves while the yes is being saved | 0 sent. On the way back: 1. |
| Server late with the answer | The page says it is waiting. Then the card, or sent once. Past 15 seconds: the card, and a late yes is not used. |
| Two tabs | A yes sends only the question of its own tab. A no in one tab: the next question in the other gets the card. |
| Slow line, away and back | 0 before the yes, 1 after. |
| Offline, sent from the bar, then back online | 1, with a yes. The browser showed its own error page while offline. |
| Ended sign-in | The page asks: sign in again, or ask without signing in. The second leads to the card. |
| Sign-in on the way | The question is kept, and the card comes for the account. |
| Another person signs in | They do not get the question. |

## 2. Phone and website: one answer

A no given on the phone, or in another tab, holds at the next question here. A question already on its way in another tab is stopped. One gap: minor 4.

## 3. Words, keyboard and screen reader

- Title, text, both buttons and the line after a no: equal to `docs/legal/07-consent-wording.md` and to the phone.
- Both buttons have the same size, colour and weight at 320, 360 and 1440 pixels. No sideways scroll.
- Leaving, going back, reloading or pressing Escape is no yes.
- By keyboard: focus goes to the title, then Allow, then Not now, with a visible outline. Read out as a region with a heading, the text and two buttons.
- Focus is lost in two cases: minors 6 and 7.

## 4. The server's lock, without the page

| Person | Answer |
| --- | --- |
| Visitor, or a member with no answer | Fixed rules. Nothing outside. |
| No | Refused. Nothing outside, nothing stored. |
| Yes | Goes to the model (a stand-in here). |
| Ended sign-in | Refused as signed out. |

A yes to older words: minor 8.

## Findings

### Major

| # | Where | Trigger | Smallest fix | Tried | On `main` too |
| --- | --- | --- | --- | --- | --- |
| 1 | The plan link page, and both app notices: `apps/web/app/(consumer)/privacy/page.tsx:25`, `apps/site/src/pages/privacy/app.astro:167`; also row 18 in `docs/legal/19-tester-privacy-check.md:330` | An open privacy point: page and severity only | One sentence in both notices, and row 18 to match. Or change the page: the owner's choice. | no, the words are the owner's | no: the old sentence was true there |

### Minor

| # | Where | Trigger | Smallest fix | Tried | On `main` too |
| --- | --- | --- | --- | --- | --- |
| 1 | `apps/web/app/(consumer)/ask/AskAnswer.tsx:183`; `src/consumer/session/browserKeys.ts:17` | A sign-in reaches its end date while a question waits. The page says "Your question waits", but the tab no longer holds it. After one more load, or "Sign in" in the top bar, the Ask page is empty and says nothing. | At the end date, leave the held question in the tab (it is tied to its person), and hold it again whenever a signed-in person's question waits signed out. | yes: a new test is red before and green after, and the whole web app stays green. The change at line 183 alone is not enough. | no: there the words were in the address |
| 2 | `apps/web/app/(consumer)/ask/AskHeld.tsx:36` | The number in the address is not known: opened in a new tab, or a reload in a browser that keeps nothing. The Ask page is empty and says nothing. | One line: "We no longer have that question. Ask it again." | no | no |
| 3 | `apps/web/src/consumer/components/AskSend.tsx:11` | Scripts never load. Ask does nothing and says nothing. On `main` it led to "Tilly needs JavaScript". | Show that line beside the field when there are no scripts. | no | no |
| 4 | Ask page and Privacy page (`/me/privacy`) | An open privacy point: page and severity only | The orchestrator has it | no | no: the note it is about is new |
| 5 | `apps/web/test/ask-consent.test.tsx:115` | A test gap. With the form changed to put the question in the address again, all 61 tests of the two main files stay green, and so do 723 tests of the Ask page, the form and the web app's shared parts. The tests look only after the page has taken the words out. The running build is right. | Check each address the router is given. | shown by taking the piece out | the test is new |
| 6 | `apps/web/app/(consumer)/ask/TillyCard.tsx:24` | The card comes while the person types a second question. It takes the focus, and the rest of the letters are lost. | Do not take the focus while a field has it. | no | no |
| 7 | `apps/web/app/(consumer)/ask/AskAnswer.tsx` | After "Allow" the button goes and the focus falls to the page. A keyboard user starts at the top again. | Put the focus on the "Tilly is looking" line. | no | no |
| 8 | Privacy page (`/me/privacy`), and the server's lock | An open privacy point: page and severity only. It cannot happen today, as only one version of the words exists. | The orchestrator has it | no | yes |
| 9 | Ask page at 320 x 568 | Both buttons start under the bottom bar until the person scrolls. Both are hidden alike. They are 38 pixels high. | Scroll the card into view above the bar. | no | the bar is on `main` too |

Minors 1, 2, 3, 5, 6 and 7 are new with this change. Minor 4 is new too, but does not weaken what `main` does. Minors 8 and 9 are older in part.

Already an open row, not counted again: "pxaiyes round 1, #7" (a hosted service that compares words for search; off today).

## Tests

Tests: pass

Whole web app, once:

```
 Test Files  249 passed (249)
      Tests  3355 passed (3355)
First screens: 67 measured, 0 over 300.0 KB; biggest /activity at 298.3 KB.
```

The API's Ask tests:

```
 Test Files  20 passed (20)
      Tests  203 passed (203)
```

The site's test of the app notice:

```
# tests 30
# pass 30
# fail 0
```

**Taken out, one at a time**, on `ask-consent` and `said-no` (61 tests). Control with nothing taken out: 61 passed.

| Taken out | Red |
| --- | --- |
| A visitor is not asked | 22 |
| Only a no stops a member | 24 |
| The version of the words is not looked at: account, visitor | 1, 1 |
| A no that was not saved does not count | 1 |
| A no does not drop the question | 12 |
| The next person at the browser gets the question | 1 |
| An ended sign-in goes on as a visitor | 4 |
| A link's words stay in the address | 14 |
| A no elsewhere: while a yes is saved, while a question is on its way | 1, 1 |
| A refusal by the server is not shown as the card | 1 |
| The two buttons do not look alike | 1 |
| The held question's address carries its words | 34 of 59 in `ask-consent` |
| The form puts the words in the address | **0** (minor 5) |
| The server's lock (`said-no.test.ts` of the API) | 6 of 24 |

**Older tests:** read line by line. They changed only where the behaviour did: say yes first, choose at the card, no words in the address. None is weaker. One check went with the text it was about: the link from the "no" line to Privacy. The card takes its place.

## Not checked

- **The join with today's `main` (`73f414ba8`).** Only `STATUS.md` clashes. Two pieces landed there during this check, and one of them is about page size. Run the web app with the size check once on the join.
- A real phone. The phone's code was read, and its answers were written through the API.
- A real screen reader. The page was read as the browser hands it over.
- The browser flows the hand-over lists as not run (`f02-home-and-ask`, `ask-source-link`, the journey steps).
- Browsers other than Chromium.
- Types and lint. The build passed.

## Ready rows for `docs/OPEN-ITEMS.md`

Major 1 needs no row: it is put right before landing.

```
| pxL1 round 1, #1 | `.review/pxL1-r1.md`; apps/web/app/(consumer)/ask/AskAnswer.tsx:183; apps/web/src/consumer/session/browserKeys.ts:17 | A sign-in reaches its end date while a question waits: the page says it waits, but after one more load it is gone without a word. Leave the held question in the tab at the end date, and hold it again. | minor |
| pxL1 round 1, #2 | `.review/pxL1-r1.md`; apps/web/app/(consumer)/ask/AskHeld.tsx:36 | An address with a number this tab does not know shows an empty Ask page. Say that the question is gone and to ask again. | minor |
| pxL1 round 1, #3 | `.review/pxL1-r1.md`; apps/web/src/consumer/components/AskSend.tsx:11 | With no scripts, Ask does nothing and says nothing. Show "Tilly needs JavaScript" beside the field. | minor |
| pxL1 round 1, #4 | `.review/pxL1-r1.md`; Ask page and `/me/privacy` on the website | A small privacy point; the detail is with the orchestrator. | minor |
| pxL1 round 1, #5 | `.review/pxL1-r1.md`; apps/web/test/ask-consent.test.tsx:115 | No test turns red when the form puts the question in the address again. Check each address the router is given. | minor |
| pxL1 round 1, #6 and #7 | `.review/pxL1-r1.md`; apps/web/app/(consumer)/ask/TillyCard.tsx:24; AskAnswer.tsx | The card takes the focus while a person types a second question. After "Allow" the focus is lost. | minor |
| pxL1 round 1, #8 | `.review/pxL1-r1.md`; `/me/privacy` on the website; apps/api/src/modules/ask/said-no.ts | Settle before the words of C-AI change for the first time; the detail is with the orchestrator. | before new words |
| pxL1 round 1, #9 | `.review/pxL1-r1.md`; the Ask page's card at 320 x 568 | Both buttons start under the bottom bar until the person scrolls. | minor |
```

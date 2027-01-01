# pxL1-fix5: a person's last word about Tilly, the two rare cases of round 5

Status: finished
Ran as: the model and effort named in the brief (effort: medium). No helpers.
Start: `1a4dec989` joined with `main` at `14a90f3ab`. `.review/pxL1-r5.md` is copied in.

This repository is public. Privacy points stand here by page and severity only. The orchestrator has the detail.

**Order of release, as before: the API goes out before the website.** This step changes no API, contract or database file, and adds no package.

## What changed

| Point | Now |
|---|---|
| 1. Major 1 | A tab that is opened asks the open tabs for the notes that the browser could not keep. No question leaves before that short look is over. It ends after 300 ms, so a tab that is alone never hangs. Only the first question after a page load waits, about a quarter of a second. |
| 2. Major 2 | A no that was not saved is always sent again once the line is back, also over a yes from another device. Once the browser knows that it is saved and that it went over a later yes, it does not go over another. The person is asked once more, and then no more. |
| 2, found on the way | An older no in the account was taken for the new one, so the new one was not sent. It is sent now. |
| 1, found on the way | With storage full or off, one tab could wipe a no that another tab had noted in the same few milliseconds. It no longer does when it has no note of its own to take away. |
| 3. Minor 1 | The account's answer is read before the card comes back. One tap is enough. |
| 3. Minor 2 | The second look stays, and has a row. It still does something: with it taken out, 5 to 29 of 3,000 days go wrong in each set-up with storage full or off. |
| 3. Minor 3 | The sentence in `.handover/pxL1-fix4.md` is mended, and the random days now open and close tabs. |

## Words, for the owner

On `/me/privacy`, the decided sentence: "There is also a yes from another device. Answer here if you want to change it."

It now stands after "Off, not saved yet. No AI service gets your questions from this browser. Your other devices may not know yet." Before, the page said "Off now." there, as nothing was left to save. Now the no is still to be sent, so the page says so. When it is saved, both go and "Off now." comes.

The consent words are byte for byte those of `main` (compared by checksum).

## Tests run

**The net**, `apps/web/test/tilly-last-word.test.ts`. 3,000 random days in each set-up. The first five are those of both hand-overs. Six are new. "A tab opened after a no" is the checker's kind of set-up for major 1.

| Set-up | Wrong days, code before | Wrong days, now | Questions sent, now |
|---|---|---|---|
| ordinary | 6 | 0 | 22,468 |
| two devices | 11 | 0 | 22,938 |
| full | 4 | 0 | 25,599 |
| refused | 5 | 0 | 25,900 |
| clocks off | 4 | 0 | 22,675 |
| new tabs | 7 | 0 | 29,089 |
| full, new tabs | 39 | 0 | 36,751 |
| refused, new tabs | 56 | 0 | 35,895 |
| full, a tab opened after a no | 494 | 0 | 39,974 |
| a yes on the phone | 5 | 0 | 24,227 |
| full, a yes on the phone | 3 | 0 | 27,680 |

- Wrong is: a question after a no of the same browser or a saved no, a lost no that is not sent again, a saved no that lies over a second later yes, or a yes asked for again and again.
- The old five were 0 under the old rule, which did not count a lost no beside an unheard yes. Now it counts.
- Not counted: a page that no open tab could tell, and the 3 milliseconds until another tab is told.
- 12,000 more days with other numbers in each set-up, 132,000 in all: no question after a no. 2 days were wrong in another way, see Known limits. Such days also found a fault in an early form of this repair; it is gone.

**The website, all tests that use the changed files**, in three parts, without the net:

```
 Test Files  29 passed (29)
      Tests  755 passed (755)
 Test Files  29 passed (29)
      Tests  456 passed (456)
 Test Files  1 failed | 28 passed (29)
      Tests  1 failed | 663 passed (664)
```

The one that fails is not from this change: `consumer.test.ts:166` expects a date without its year, and the year has changed. It has a row.

**The net:**

```
 Test Files  1 passed (1)
      Tests  11 passed (11)
```

**Contracts:**

```
 Test Files  30 passed (30)
      Tests  379 passed (379)
```

**Size**, with the build of the web app:

```
First screens: 67 measured, 0 over 300.0 KB; biggest /takes at 295.0 KB.
```

Lint and types of the web app: no errors.

**A real browser** (Chromium, the built web app, a stand-in for the API that follows the route's rule), 13 checks:

| | Now | Code before |
|---|---|---|
| Major 1: the no slow, the no lost, and a reload after each (4) | 4 right | 4 wrong |
| A tab that is alone; the next question in the same page (2) | right: 442 to 489 ms from the page load to the question; then 53 ms | right: 188 to 222 ms; then 77 ms |
| Major 2: the sentence, "not saved yet", sent when the line is back, then plainly off (4) | 4 right | 4 wrong |
| A later yes on the phone stands; asked once, then never again (2) | 2 right | 2 right |
| Minor 1 (1) | 1 tap | 2 taps |

**Red without the change.** 14 pieces were taken out one at a time, beside a control that stayed green. All 14 turn a test red. The whole file as it was turns all 11 set-ups red.

**Not run:** the API's tests on a database (no file of the API changed since `1a4dec989`, and no database runs here), the rest of the web suite, the phone.

## Older tests changed

- Three tests held the old rule, "a yes from another device is not written over". They hold the decided one now: in `tilly-answer` (four clocks), `ask-consent` and `privacy-tilly`.
- `tilly-answer`: a tab counts as open once its short look is over, and all tabs close after each test. The visitor's test now checks a new tab with others open, and with none.
- `ask-consent` and `said-no` wait for the short look once, at the start.
- The net: messages from one tab arrive in the order they were sent, as in a browser. Lost noes that were counted apart are now wrong.

## Done when

1. Major 1: done, at random and in a real browser.
2. Major 2: done, with the decided sentence.
3. Minor 1 done. Minor 2 stays, with proof and a row. Minor 3 done.
- 3,000 days each, 0 questions after a no: done.
- Consent words the same; an old client served as before (the API is untouched); no database step, no new package, no first screen over 300 KB: done.
- The counts are above, it is pushed, and no test, server or browser runs any more.

## Known limits

- Ask page and `/me/privacy`, minor, privacy: 2 of 132,000 random days. In one a no was not sent again, as the account had another device's no by then. In one a no lay over a later yes twice. It has a row.
- A no can also lie over a second later yes when its own reply was slow or lost: 3 noes in those 132,000 days. The person is then asked again each time.
- Ask page, minor, privacy: an open tab that the browser has put to sleep, or that is busy for longer than the short look, answers late. It is heard then. Same row.
- The phone does not send `lastKnownAt` yet. It has a row from before.
- No real phone, and no browser other than Chromium.
- The branch name was given to this session. By decision 146 it should be renamed when it lands.

## What is left

- Release the API first, then the website.
- The brief says "only on Nilay's yes to list 179". This session took the start of the work as that yes; it found no record of it in the repository. Please confirm before landing.
- The owner reads the sentence above in its new place.

## Founder said

Nothing in this session.

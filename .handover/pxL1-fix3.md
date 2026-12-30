# pxL1-fix3: the website asks before the first question goes to Tilly, repair of round 3 of 4

Status: finished
Ran as: the model and effort named in the brief (effort: medium). No helpers.
Code tip: `8f08319e8`; after it only this file changed. Start: `36ac58026` joined with `main` at `f6747b16b`, and later with `main` at `f0d22ad67`. No clash.

This repository is public. Privacy points stand here by page and severity only. The orchestrator has the detail.

## What changed

| Point | Now |
|---|---|
| Major 1, Ask page and Privacy page | Closed for all four ways in the brief, in this browser and on the person's other devices. Answers are saved in the order of the taps. If an older yes lands after a no, the no is saved once more by itself. One part that no browser can settle is left (see Known limits). |
| Major 2, Privacy page | After 15 seconds with no reply the page says "We couldn't confirm that your answer was saved. Try again in a moment." It does not say "You haven't answered yet", also not after a reload. When the reply comes, the switch shows the answer and the line goes, without a reload. |
| Minor 1, Ask page | Closed. A link's words go from the page's data and from the history entry as soon as the question is taken up, not only when a sign-in ends. |
| Minor 2 | A test is there. It is red when the second look is taken out. |
| Minor 3 | Both lists on the notices name the questions to Tilly. |
| Minor 4 | The comment in `tillyAnswer.ts` says what the code does. |

Two things a person can notice:
- After a yes that got no reply, the card asks once more at the next question.
- After a no here, a yes given on another device within 10 minutes is not used here until the person answers here. Later than that, it counts at once.

A page that stays open also tries a no that was not saved again, every 30 seconds. Before, it waited for the next page or question.

Not touched: the consent words and their version (byte for byte), the server, the database. No new package.

## Changed words, for the owner

| Where | Before | Now |
|---|---|---|
| `/me/privacy`, a save of Tilly's answer that failed | the reason alone | "We couldn't confirm that your answer was saved." and then the reason, as the card says it |
| The same and the card, no reply after 15 seconds | "... That didn't work on our side. Try again in a moment." | "We couldn't confirm that your answer was saved. Try again in a moment." |
| `/privacy` and site `/privacy/app`, what the browser keeps | "until you close the tab, what you typed before you sign in" | "until you close the tab, what you typed before you sign in and your questions to Tilly" |
| Site `/privacy/app`, "Plansy in a browser" | If you said no to Tilly and we could not save it yet, that no stays in this browser after you sign out, without your name or your account number, until it is saved. | If we are not sure yet that your yes or no to Tilly was saved, a note of it stays in this browser after you sign out, without your name or your account number, until we can check it. |

The last one had to change: a yes with no reply is noted now too.

## Tests run

**The net, written first.** `apps/web/test/tilly-last-word.test.ts`: 3,000 random days, three tabs in two browsers, page loads, slow, lost and late replies, one browser in five without locks. Each day is the same at every run.

- Before the change: 256 of 3,000 days wrong.
- After: 0 wrong. 40,000 other days were played once by hand: 0 wrong.
- Counted on their own and not as wrong: a yes and a no on two devices at the same moment (Known limits), a question that the server's own no stops, and one from another device in the short time before the no is saved again.

Whole web app, once, on the code tip, in two halves:

```
 Test Files  129 passed (129)
      Tests  1602 passed (1602)
 Test Files  129 passed (129)
      Tests  1893 passed (1893)
```

Together 258 files and 3495 tests. The size check, which also builds the web app:

```
First screens: 67 measured, 0 over 300.0 KB; biggest /me/privacy at 298.6 KB.
```

The site's test of the app notice:

```
# tests 30
# pass 30
# fail 0
```

Types and lint of the web app and the site: no errors. Both build.

**Red without the change.** 34 pieces were taken out one at a time, beside a control that stayed green. Every one turns a test red. Five did not at first (one of them was a mistake in the check itself): the tests were made stricter or added.

**In a real browser** (Chromium, the built web app, a stand-in for the API, two devices, the real 15 seconds): seven walks. In the five of major 1, 0 questions were sent, the account held the no at the end, and both devices showed the card. The slow yes on the Privacy page was right before and after the reply. A plain yes sent its question on both devices, and a plain no stopped both. A link's words, with two questions: none in the scripts, the history entry or the page after the sign-in ended. Back still finds the person's question.

**Older tests changed:**
- `ask-consent`, "said no in another tab while the yes here was being saved": it also checks now that the no is saved once more.
- `browserKeys`: two new keys on the list. It also loads one file ahead, as it failed at times on a busy computer, before this change too.
- The two tests of the notices have the new words.
- None is weaker.

## Done when

1. Majors 1 and 2, all ways in the brief, on this device and on another: done, with the one limit below.
2. Minors 1 to 4: done.
- The counts are above, it is pushed, and no test, server or browser runs any more.

## Known limits

- Ask page, a small privacy point: two devices at the same moment. Only the server can put them in order, and no server file was to change. It has a row in `docs/OPEN-ITEMS.md`. It is on `main` too.
- When a late yes lands, other devices can see it until a page of the first browser is open and looks: at once when it hears the reply, else within about 30 seconds.
- `/me/privacy` has 1.4 KB left under the limit (2.6 KB before).
- The first address of a link stays in the browser's own history and page timing. No page can take it out.
- No real phone, no real screen reader, Chromium only. The browser walks used a stand-in for the API.
- Not run: the API's tests (no API file changed) and the browser flows that need the whole stack.
- The branch name was given to this session. By decision 146 it should be renamed when it lands.

## What is left

- Round 4 of the check, the last.
- The owner reads the changed words.

## Founder said

Nothing in this session.

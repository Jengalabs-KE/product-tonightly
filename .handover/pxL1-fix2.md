# pxL1-fix2: the website asks before the first question goes to Tilly, repair of round 2 of 4

Status: finished
Ran as: the model and effort named in the brief (effort: medium). No helpers.
Code tip: `0312dd5`; after it only this file changed. Start: `bcf64e87d` joined with `main` at `c4c1100f9`, no clash. `main` had not moved at the end.

This repository is public. Privacy points stand here by page and severity only. The orchestrator has the detail.

## What changed

| Point | Now |
|---|---|
| Major 1, Ask page | Closed. The same race was looked for in the other places that read or save an answer: another tab, the Privacy page, and a yes that is being saved. Answers are now saved one at a time, in all tabs. A yes that is not saved leaves an older no as it was. |
| Major 2, Privacy page | The page is right again as soon as the no is saved, by whichever page or tab saved it, without a reload. Also when the answers could not be loaded before. |
| Minor 1 | The line "Tilly needs JavaScript" on the home page has the colour of the field's text. |
| Minor 2 | What was typed since the question was sent is kept, with the focus, in the field on the page and in the one in the bar. The card does not take the focus then. |
| Minor 3 | "Allow" has the same limit as the reading: 15 seconds. Then the card says that the answer may not be saved, and both buttons work again. The switch on the Privacy page has the same limit. |
| Minor 4 | Two tests (connection back, focus at an error), one line less, one comment put right. |
| Minor 5, Ask page | Closed. |
| Minor 6, Ask page | Done as decided: the page says that a question waits for the person who asked it, with "Sign in to see it" and "Delete it". |
| Minor 7, sign-out and `/privacy/app` | Done as decided, with one sentence in the notice. |
| Minor 8 | When a card comes while the person types, a line is read out. |

Found on the way and put right: with Back, the router could draw an old page of a link from its memory. A dropped or deleted question does not come back that way.

Not touched: the consent words, their version, the server's lock, the row and the private note on minor 8 of round 1. No database step and no new package.

## Changed words, for the owner

| Where | Before | Now |
|---|---|---|
| Ask page, after a sign-in that ended by itself, title | You're no longer signed in | A question to Tilly waits here |
| The same, text | Your question waits. Sign in again, or ask without signing in: then your saved allergies and diet are not used. | It waits for the person who asked it. Sign in as that person to see it. If somebody else signs in, it is deleted. |
| The same, buttons | Sign in again / Ask without signing in | Sign in to see it / Delete it |
| After "Delete it" (new) | | The question is deleted. |
| Read out only, when a card comes while somebody types (new) | | Your question to Tilly waits. There is a choice for you below the Ask field. |
| Site `/privacy/app`, "Plansy in a browser" (new sentence) | | If you said no to Tilly and we could not save it yet, that no stays in this browser after you sign out, without your name or your account number, until it is saved. |

The older card ("You're no longer signed in") stays for a question that is asked after the sign-in has ended.

**Two choices the owner can change:** minor 6 (the waiting question is hidden, and "Ask without signing in" is no longer offered for it) and minor 7 (the no stays in the browser until it is saved).

## Tests run

Whole web app, once, on the last code commit, in two halves:

```
 Test Files  129 passed (129)
      Tests  1616 passed (1616)
 Test Files  128 passed (128)
      Tests  1857 passed (1857)
```

Together 257 files and 3473 tests. The size check: 67 first screens measured, 0 over 300.0 KB. The biggest is `/me/privacy` at 297.4 KB (296.7 KB before this repair on the same join). `/ask` is 274.9 KB.

```
Budget kept.
```

The API's Ask tests, fresh database (no API file was changed):

```
Built tonightly_b28 from 171 migrations.
 Test Files  20 passed (20)
      Tests  203 passed (203)
```

The site's test of the app notice:

```
# tests 30
# pass 30
# fail 0
```

Types and lint of the web app and the site: no errors. Both build.

**The race of major 1.** On the real page with every reply delayed at random, 200 times: 0 questions sent. The test also checks that the race really happened, more than 20 times. In two tabs with delays and lost saves, 200 times: a no was never read as a yes.

**Red without the change.** 34 pieces were taken out one at a time, beside a control (146 passed). 29 turned tests red at once. Four did not, as their tests were too weak: the kept letters, the focus at an error, the words twice in a link, and reading again on the Privacy page. The tests were made stricter, and all four are red now. One piece was not needed and is gone. The check in "Found on the way" was taken out by hand later: red.

**In a browser** (Chromium, the built web app, a stand-in for the API): the letters on a slow line in three fields; the new card at 320 and 1280 wide, light and dark (both buttons 44 high, above the tab bar, no sideways scroll); another person signs in; Back after a "Not now"; the home page with no scripts; every request that a link's page makes.

**Older tests changed:**
- `ask-consent`, `ask-signed-in`: after a sign-in that ended, they expect the new card, and that the words are nowhere on the page. Three tests let the next person's sign-in send the question that was on the page. By the decision on minor 6 they now expect that it is not sent and is deleted.
- `ask-consent`, `privacy-tilly`, `guest-signed-in-page`: the note of a no has a new form.
- `said-no`: its stand-in session says who is signed in.
- None is weaker.

## Done when

1. Major 1, with the two tests of the report and the race 200 times with 0 sent: done.
2. Major 2, without a reload: done.
3. Minors 1, 3, 4 and 8 closed; minor 2, what was typed since is kept: done.
4. Minors 5, 6 and 7: done.
- Changed words are in the table. It is pushed. No test, server or database runs any more.

## Known limits

- A sign-out with an unsaved no can take up to 5 seconds longer when our server does not reply.
- A browser without locks between tabs saves one at a time in each tab only.
- `/me/privacy` has 2.6 KB left under the limit. Run the size check again if another piece adds to it.
- A browser whose clock is behind can keep a no and never send it, as before. It goes on holding there.
- No real phone and no real screen reader. Chromium only. The browser walk used a stand-in for the API.
- Not run: the browser flows that need the whole stack.
- The branch name was given to this session. By decision 146 it should be renamed when it lands.

## What is left

- Round 3 of the check.
- The owner reads the changed words and the two choices.

## Founder said

Nothing in this session.

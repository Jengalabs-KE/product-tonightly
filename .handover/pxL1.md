# pxL1: the website asks before the first question goes to Tilly

Status: finished

Model and effort: as set in the brief (effort: high). Not named here, as the repository is public and names no AI tool.
Started from oracle/pxsize-land at 1b59547b0, joined with origin/main (nothing newer on main at the end).
The branch name was given to this session. By decision 146 it should be renamed when it lands.

## What changed

**1. The question waits at the card** (`apps/web/app/(consumer)/ask/`: `AskHeld.tsx`, `TillyCard.tsx`, `AskAnswer.tsx`)

- With no answer yet, the question is held and the C-AI card comes, word for word as in `docs/legal/07` and on the phone (version `c-ai-1`). A test compares all three.
- "Allow and ask" sends the held question once. "Not now" drops it and shows the phone's line on what still works. The two buttons are equal and stand side by side, also at 320 wide. Leaving the card is not a yes.
- The answer is read again before every question, so a second try after an error asks again if it has to.
- The question is held in the tab (`src/consumer/lib/askHold.ts`). Our addresses carry only a number (`/ask?h=...`), an example its place in the list (`/ask?eg=1`). A link from outside that brings words (`/ask?q=...`) has them taken out of the address at once.

**2. One answer for the person** (`apps/web/src/consumer/me/tillyAnswer.ts`)

- Signed in: the account's latest answer counts, given here or on the phone, with its version; the server writes the time. A yes to older words asks again.
- A no in Privacy holds from the tap, before the save is through, also in other open tabs. A question on its way is stopped. A no that could not be saved is noted in this browser and still holds after a new sign-in.
- **A visitor:** the phone has this case, so the website does the same. It asks, and keeps the answer on this device only. It goes when a sign-in here ends. It never becomes the account's answer.

**3. A sign-in that has ended**

- The question no longer goes out as a visitor's by itself. Sign-in opens with the question kept. Back without it, the person chooses: "Sign in again" or "Ask without signing in". After the second, the visitor's card comes first.
- The next person who signs in does not get the question.
- The phone's half is more than a few lines and stays as a row.

**4. The server's rule is unchanged.** A new test skips the card: signed in with no answer, after a no, and signed out. No model, web search or speech call is made. (In `said-no.ts` only a comment changed.)

**5. The Privacy page's sentence is true**, and so are both privacy notices, which said that the website does not ask.

**Size.** The Ask field needs code in the browser now. The first version put it in every page twice, and four pages went over 300 KB. The layout now hands the field to the top bar, so it goes out once. Biggest page: `/activity`, 297.6 KB before, 298.3 KB now.

## Changed words

| Where | Before | Now |
|---|---|---|
| Me, Privacy and consents, no answer yet | You haven't answered yet, so Tilly still answers you on this website. | You haven't answered yet, so we ask you before your first question. |
| Web `/privacy` | On the web, Tilly answers before you have said yes or no, by the fixed rules only. | On the web, we ask you before your first question to Tilly, and the question waits for your answer. If you are not signed in, Tilly answers by the fixed rules only. |
| Site `/privacy/app` | You can ask Tilly a question there before you have said yes or no to Tilly. The website does not ask you first. Until you say yes, Tilly answers there by fixed rules only, and no AI provider gets your question. | The website asks you before your first question to Tilly, and the question waits for your answer. Until you say yes, no AI provider gets your question. If you are not signed in, Tilly answers there by fixed rules only, and no AI provider gets your question. |
| Ask page, heading for screen readers | Tilly's answer: ... | Your question to Tilly: ... (or "Ask Tilly") |
| Ask page, after a no | You turned Tilly off... with a link | not shown there any more: the card comes, as on the phone |
| Ask page, a sign-in ended (new) | | "You're no longer signed in". "Your question waits. Sign in again, or ask without signing in: then your saved allergies and diet are not used." "Sign in again", "Ask without signing in" |
| Ask page, an answer not saved (new) | | We couldn't confirm that your answer was saved. (and the reason) |

The phone's own words, now on the website too: the C-AI card; "You can still explore places and plan with friends without Tilly."; "Checking if Tilly may answer. Your question waits until we know."; "You're offline. Your question waits until you're back online."

## Pictures

`.handover/pxL1/`: `card-light-320.png`, `card-light-1440.png`, `card-dark-320.png`, `card-dark-1440.png` (48 to 63 KB), from the built web app. While they were taken, no request held the words of the question and no outside address was opened.

## Tests

Whole web app with the size check, once, nothing beside it:

```
 Test Files  249 passed (249)
      Tests  3355 passed (3355)
First screens: 67 measured, 0 over 300.0 KB; biggest /activity at 298.3 KB.
```

The API's Ask tests, fresh database:

```
Built tonightly_b28 from 171 migrations.
 Test Files  20 passed (20)
      Tests  203 passed (203)
```

The site's test of the app notice: `# tests 30  # pass 30  # fail 0`.
Types and lint: web, api and site, no errors.

**Red without the change.** 39 small changes were taken out one at a time, beside a control with nothing taken out (186 passed). 38 turned tests red. Each of the 59 tests in `ask-consent.test.tsx` and both in `said-no.test.tsx` was red at least once. Some counts: no gate at all, 61 red; only a no stops, 24; an ended sign-in goes on as a visitor, 10; a no does not drop it, 12; the question in the address, 68; the version not looked at, 1 and 1; the note of a no goes at sign-out, 2; the old Privacy sentence, 1. The server's lock taken out: 1 red. The site's old sentence: 2 red.
The one that stayed green: `AskAnswer.tsx` forgets a yes just given once it is used. No test shows a case where that matters; it stays as a guard.

**Older tests changed**, as the behaviour they described is the one this task changes:
- `ask-signed-in`, `said-no`, `signed-out`: they say yes first, or choose at the new card. Where they expected a question to go on as a visitor's by itself, they now expect that it waits.
- `consumer.test`, `ask-page`: the field and the chips carry no words in the address.
- `return-address`, `top-bar-words`: the top bar is handed its field.
- `privacy-tilly`, `privacy/page`, site `app-privacy`: the new sentences.
- `browserKeys`: three new keys.

**Changed but not run:** `f02-home-and-ask.spec.ts`, `ask-source-link.spec.ts` and `tests/journey/support/steps.ts` say yes at the card now. They need the whole stack. Types and lint are clean.

## Done when

1. Every way in waits at the card: done. Tested signed in and as a visitor, for the Ask page, the field in the bar, the field under an earlier question, a chip, a link with words, a reload, the back button, two tabs, a second try after an error, and while signing in.
2. One answer for the person: done.
3. "pxaiyes round 1, #4" on the website: done. The phone's half is a row.
4. The second lock: done, by a test at the server.
5. The Privacy sentence: done.
- Counts are above. It is pushed. No test runs any more.

Rows in `docs/OPEN-ITEMS.md`: "pxaiyes, the website never asks" is out. "pxaiyes round 1, #4" is now the phone's half only. New: "pxL1, a visitor takes a yes back". Row 18 in `docs/legal/19` is true.

## Known limits

- A card that is already open does not go away by itself when a yes is given elsewhere. One tap or a reload is enough.
- A visitor has no page to take a yes back, as on the phone (the new row). Their questions are answered by fixed rules only.
- A link from outside with words in it has already reached our own web server in that first address. Nothing goes on from there.
- A question sent before the page's scripts have loaded waits for them. Without scripts Tilly does not answer, as before.
- `/activity` and `/plans` have 1.7 KB left under the limit.

## What is left

- The owner looks at the card once before the first friends (point 110).
- Run the browser flows above on the whole stack when it is next up.
- Land it, and rename the branch.

## Founder said

Nothing in this session.

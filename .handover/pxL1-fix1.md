# pxL1-fix1: the website asks before the first question goes to Tilly, repair of round 1 of 4

Status: finished
Ran as: the model and effort named in the brief (effort: medium). No helpers.

## Read this first: where the code came from

The start branch in the brief (`claude/pxl1-rev-jwma58`) holds only the report, not the code. The code is at the commit the brief names, `71a9c0321`, on another branch. That branch also holds one piece that is not on `main` (`55539472e`, parties on the phone). So this branch is `main` (`73f414ba8`) + the report + the six pxL1 commits, copied over one by one with no clash. The parties piece is **not** in here. `main` had not moved at the end.

## What changed

**Major 1, the words.** The page of a plan link stays as it is. From its code, and from tests:

- A guest who is not signed in can ask Tilly there without being asked first: so.
- Our own fixed rules answer, and no AI provider gets the question: so. The API's test has a model switched on and counts no call. One open row stays true: "pxaiyes round 1, #7", a hosted service that compares words for search, off today. Before it is switched on, these words must change too.
- **For a signed-in person it is not as simple.** If this browser is already a guest on that plan, a signed-in person can ask there too. The question goes out as the guest's, and their own yes or no is not looked at, also a no. If the browser is no guest there, they must join first, and then they leave that page for the plan in their account. So the notices say this part as well.

The same words now stand in both notices and in `docs/legal/01-privacy-notice.md`. Row 18 says the same facts. One more sentence had no exception: the line under Tilly's switch on the Privacy page. It is put right. The help page and the shop texts say nothing of the kind.

**Minor 4, a no that was not saved.**

- It is tried again when any page of the web app opens, when the connection is back, when the Privacy page opens, and at the next question.
- The Privacy page of this browser shows the switch as off with "Off, not saved yet". It says so too when the answers cannot be loaded.
- Until it is saved, every question from this browser waits at the card, so none goes to a model.
- It is not sent twice if only the reply was lost. It never goes to another person's account. A yes waits for an older no that is on its way, so the yes is the last word.
- If the account holds a yes that is newer than the no (given on another device), the no is not written over it. It goes on holding in this browser, and the card asks at the next question.
- **What the phone knows until then: nothing.** The phone and the server keep the last answer that was saved. If that was a yes, the phone goes on asking Tilly as before.

**Minor 8** needs the server: one row in `docs/OPEN-ITEMS.md`, by page and severity.

**The other minors, each with a test:**

| # | Now |
|---|---|
| 1 | When a sign-in ends by itself, a question that waits stays in the tab, for its own person only. A chosen sign-out still takes it. |
| 2 | An address with a number this tab does not know says that the question is gone. After a "Not now" nothing is said. |
| 3 | With no scripts, each Ask field says that Tilly needs JavaScript. |
| 5 | Every address our code gives the router is checked for the words of the question. |
| 6 | The card does not take the focus while the person is in a field. |
| 7 | After "Allow and ask" the focus is on Tilly's line, and stays there when the answer comes. |
| 9 | The card scrolls clear of the tab bar. At 320 x 568 both buttons end at 488 and the bar starts at 507. |

The two buttons of the card: 44 high, same size, colour and weight, measured in a browser at 320, 360, 375 and 1440 wide. The two buttons after a sign-in that has ended are made the same way.

This repair does not touch the server's lock, the consent words (C-AI), `layout.tsx`, `AskForm` or the front page. In the top bar only the line for browsers without scripts is new.

## Changed words, for the owner

| Where | Before | Now |
|---|---|---|
| Web `/privacy`, site `/privacy/app`, `docs/legal/01-privacy-notice.md` | (nothing) | On a plan link it is different: a guest who is not signed in can ask Tilly there without being asked first. So can you while you are signed in, if this browser is a guest on that plan, also after a no to Tilly. Our own fixed rules answer there, and no AI provider gets the question. |
| `docs/legal/19`, row 18 | True on the phone, and on the web since 30 Dec 2026 | The same, "except on a plan link", with the facts above |
| Me, Privacy and consents, no answer yet | You haven't answered yet, so we ask you before your first question. | You haven't answered yet, so we ask you before your first question, except on a plan link. |
| Me, Privacy and consents, a no not saved (new) | | Off, not saved yet. No AI service gets your questions from this browser. Your other devices may not know yet. |
| Ask page, a question we do not have (new) | | We no longer have that question. Ask it again. |
| Every Ask field, no scripts (was on the Ask page with a question only) | | Tilly needs JavaScript to answer. Turn it on and try again. |

## Tests run

On the joined tip `b6bf77006`; after it only this file changed.

Whole web app, once:

```
 Test Files  253 passed (253)
      Tests  3424 passed (3424)
Budget kept.
```

The size check: 67 first screens measured, 0 over 300.0 KB, the biggest is `/activity` at 298.6 KB.

Types and lint of the web app and the site: no errors.

The API's Ask tests, fresh database:

```
Built tonightly_b28 from 171 migrations.
 Test Files  20 passed (20)
      Tests  203 passed (203)
```

The API's test of a guest who asks on a plan link: `Test Files 1 passed (1)`, `Tests 23 passed (23)`.
The site's test of the app notice: `# tests 30  # pass 30  # fail 0`.

The tests and the size check were started apart, not by the one script. Same parts, same limits.

**Red without the change.** 23 pieces were taken out one at a time, beside a control (97 passed). All 23 turned tests red: minor 1: 2; minor 2: 1 and 1; minor 3: 1; minor 5 (words in the address): 33, where it was 0; minor 6: 1 and 1; minor 7: 1; minor 9: 1; 44 high: 1; minor 4: 3, 2, 1, 1, 1, 1, 7 at the Ask page and 2, 1, 1, 1 on the Privacy page; the notice: 1; the line on the Privacy page: 1.
Not taken out: the site's own sentence. The new test of the plan-link page describes what was there before, so it is green without this change.

**Older tests changed:** `browserKeys` (a waiting question goes at a sign-out and stays when a sign-in ends by itself; both are checked), `ask-consent` (the note of a no now has its time, checked more strictly), `privacy-tilly` (the new line). None is weaker.

## Size: what this piece adds to each page

Against `main` at `73f414ba8`, for all of pxL1 with this repair. The repair alone adds 0.3 KB to the biggest page.

| Page | `main` (KB) | Now (KB) | Added |
|---|---|---|---|
| `/activity` | 297.6 | 298.6 | +1.0 |
| `/plans` | 297.6 | 298.5 | +0.9 |
| `/me/privacy` | 294.9 | 296.7 | +1.8 |
| `/takes` | 294.5 | 295.5 | +1.0 |
| `/me` | 294.0 | 295.0 | +1.0 |
| `/plans/new` | 292.5 | 293.5 | +1.0 |
| `/me/want-to-go` | 292.2 | 293.2 | +1.0 |
| `/explore` | 292.5 | 293.1 | +0.6 |
| `/p/abcdefgh12` | 289.0 | 289.7 | +0.7 |
| `/p/abcdefgh12/u/1` | 287.1 | 287.6 | +0.5 |
| `/ask?q=rooftop%20for%206` | 273.7 | 280.1 | +6.4 |
| `/me/plan` | 273.9 | 274.9 | +1.0 |
| `/night/(id)/square-up` | 272.8 | 273.7 | +0.9 |
| `/ask` | 266.4 | 273.6 | +7.2 |
| `/places/(id)/acacia-coffee-room` | 271.4 | 272.4 | +1.0 |
| `/sign-in` | 266.1 | 267.0 | +0.9 |
| `/night/(id)` | 262.7 | 264.4 | +1.7 |
| `/venues/(id)` | 262.4 | 262.9 | +0.5 |
| `/events/(id)/quiz-night` | 261.0 | 262.0 | +1.0 |
| `/explore (explore v3)` | 261.2 | 261.9 | +0.7 |
| `/takes/new` | 260.8 | 261.8 | +1.0 |
| `/explore (explore fixtures)` | 260.3 | 260.9 | +0.6 |
| `/plans/(id)` | 258.4 | 259.4 | +1.0 |
| `/activities/(id)` | 258.2 | 259.1 | +0.9 |
| `/takes/(id)` | 258.0 | 259.0 | +1.0 |
| `/seen/find` | 257.0 | 258.0 | +1.0 |
| `/seen` | 256.9 | 257.9 | +1.0 |
| `/u1/places/(id)` | 256.7 | 257.6 | +0.9 |
| `/explore?screen=explore-map (explore v3)` | 256.8 | 257.4 | +0.6 |
| `/seen/invite/abcdefgh12` | 256.3 | 257.2 | +0.9 |
| `/u1/events` | 256.0 | 256.9 | +0.9 |
| `/venues/claim/(id)` | 255.9 | 256.4 | +0.5 |
| `/takes/did-you-go` | 254.7 | 255.7 | +1.0 |
| `/u1/places/(id)/photos` | 254.8 | 255.7 | +0.9 |
| `/u1/places/(id)/sources` | 254.8 | 255.7 | +0.9 |
| `/trending/(id)` | 254.7 | 255.6 | +0.9 |
| `/u1/events/(id)` | 254.6 | 255.5 | +0.9 |
| `/venues/(id)/menu` | 254.5 | 255.0 | +0.5 |
| `/venues/(id)/takes` | 253.3 | 253.8 | +0.5 |
| `/venues/(id)/help` | 252.2 | 252.6 | +0.4 |
| `/venues/(id)/bookings` | 251.6 | 252.1 | +0.5 |
| `/plus` | 249.3 | 250.3 | +1.0 |
| `/plus/upgrade` | 249.3 | 250.2 | +0.9 |
| `/plus/not-open` | 249.0 | 249.9 | +0.9 |
| `/venues` | 249.4 | 249.9 | +0.5 |
| `/venues/terms` | 247.3 | 247.8 | +0.5 |
| `/plans/(id)/booking` | 245.5 | 246.5 | +1.0 |
| `/` | 242.4 | 243.2 | +0.8 |
| `/plans/ask` | 242.0 | 243.0 | +1.0 |
| `/map` | 229.4 | 230.1 | +0.7 |
| `/party/abcdefgh12` | 225.7 | 226.4 | +0.7 |
| `/search` | 219.2 | 219.8 | +0.6 |
| `/terms` | 218.1 | 219.2 | +1.1 |
| `/save-link` | 217.6 | 218.5 | +0.9 |
| `/party/new` | 217.3 | 217.9 | +0.6 |
| `/delete-account` | 217.2 | 217.8 | +0.6 |
| `/privacy` | 215.2 | 216.8 | +1.6 |
| `/events` | 215.7 | 216.3 | +0.6 |
| `/view-as` | 213.7 | 214.7 | +1.0 |
| `/community-rules` | 213.8 | 214.5 | +0.7 |
| `/takedown-policy` | 213.9 | 214.5 | +0.6 |
| `/trending` | 213.8 | 214.4 | +0.6 |
| `/sources` | 213.6 | 214.2 | +0.6 |
| `/child-safety` | 213.5 | 214.1 | +0.6 |
| `/p/abcdefgh12/my-data` | 213.5 | 214.0 | +0.5 |
| `/collections/(id)` | 212.4 | 213.1 | +0.7 |
| `/get-the-app` | 212.3 | 212.9 | +0.6 |

## Done when

1. Major 1: done. Notices, row 18 and one more sentence, with tests for the notices.
2. Minor 4: done, with tests. Minor 8: a row.
3. Minors 1, 2, 3, 5, 6, 7 and 9: done, each with a test. Buttons: done.
4. The look of the top bar, `AskForm`, `layout.tsx` and the front page: not touched, but for the no-scripts line. No page over 300 KB.
- Counts and changed words are above. It is pushed. No test runs any more.

## Known limits

- `/activity` has 1.4 KB left under the limit and `/plans` 1.5 KB. pxU3 adds to the same pages: run the size check on the join.
- "Newer" in minor 4 compares this browser's clock with the server's. If they differ, the no is at worst kept in this browser and not sent, or sent over a yes from that short time. It is never dropped.
- The same card inside the Privacy page still has its older, smaller buttons (38 high). It is not the card of this task.
- While the person types, nothing is read out to say that the card has come.
- No real phone and no real screen reader. Chromium only.
- Not run: the browser flows that need the whole stack (the same as in `.handover/pxL1.md`).
- The branch name was given to this session. By decision 146 it should be renamed when it lands.

## What is left

- Round 2 of the check.
- The owner reads the changed words.

## Founder said

Nothing in this session.

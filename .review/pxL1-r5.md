# pxL1: a person's last word about Tilly, short check of the repair after round 4, the last

Reviewed commit: `1a4dec989` (code tip `0fa859cf6`), against `aac299dfe` and `main` at `d05640136`. That `main` is contained in it. During the check `main` moved to `14a90f3ab` (phone tests only); the join with it has no clash.
Blockers: 0
Majors: 2 (both rare. On `main` the same questions can go out, and more easily. The untrue sentence in major 2 is new)
Minors: 3
Tests: pass
Verdict: may it land: **yes**. By the brief's strict rule two majors are open. Neither lets out a question that `main` would have held back, and landing closes far more than it leaves. Release the API first, then the website. Both repairs are small and should follow soon.

The checker did not write the code and changed none. Made-up data only. This repository is public, so open privacy points stand here by page and severity only. The orchestrator has the detail.

## In short

- The three majors of round 4 are closed by their own triggers.
- After a no that was saved, no question went out from any browser on the website, in 39,000 random days. The code before this change failed in every set-up it was played in.
- A yes is asked for once more in some cases, and then holds. It is never asked for again and again.
- The API never refused a no. An old client gets what it got before.
- The consent words are the same bytes as on `main`.

## 1. The three majors of round 4

**In a real browser** (Chromium, the built web app, a stand-in for the API that follows the route's own rule): 20 walks, 17 right, 3 wrong.

| Major of round 4 | Its own trigger | Near forms |
| --- | --- | --- |
| 1. Two devices | Right | 4 of 4 right: three devices, a slow reply, a reload in the middle, a lost refusal |
| 2. Storage full | Right | 5 of 7 right. The other two are major 1 below |
| 3. The clock | Right | 4 of 4 right: a day or an hour off, both ways, and a clock that jumps |
| The line that goes by itself, both pages | Right | - |
| The known limit of the hand-over | Wrong: major 2 below | - |

**At random, the checker's own model.** The real code runs in each tab. Up to three browsers, tabs that open and close, reloads, sign-outs, slow and lost saves, lost replies, and an old phone app. 3,000 days in each set-up. The judge is the person's last word when a question leaves.

| Set-ups, 3,000 days each | Days with a question after a no (same browser, or a saved no) |
| --- | --- |
| Ordinary; three devices; many reloads; no locks; sign-outs; many new tabs | 0 in each |
| Storage full; full now and then; full with new tabs; refused | 0 in each |
| Clocks off; clocks that jump | 0 in each |
| One browser and an old phone app | 0 from the browser. On 52 days the phone's older yes was saved over the website's no: the row about the phone, on `main` too |
| A set-up made to meet major 1 | 308. The API's own no stopped more such questions, on 43 days |

- The code before this change, in seven of these set-ups: 86 to 183 days with a question after a no saved from another device, in every one. So the model does find such faults.
- Counted apart: 170 to 303 questions in a set-up went out on another device while the no was not saved yet. No browser can know of it then.
- Major 2 came up on 4 to 17 days of 3,000 on the website, and on 30 with the phone.
- After each day every card was answered with a yes. Most browsers showed none or one, a few up to four. With storage full each tab asks for itself. In the last three rounds no browser asked, also after a reload and in a new tab.

## 2. The API

On a real database, with the checker's own tests beside the builder's:

- A no is saved for all nine consents, whatever the client says it knew.
- Another person's no, or its time, changes nothing for this person.
- The refusal holds a code and one sentence, the same each time: no time, no name, no device.
- A client without the new field gets the same replies and the same rows as before.
- A refused yes saves nothing and starts no job.
- Two yeses and a no at one moment, 120 rounds: the no stood each time.

## 3. The database

There is no database step in this change: no file under `supabase/` differs. So there was nothing to run twice.

## 4. The sentences

| Sentence | So? |
| --- | --- |
| "You said no to this in the meantime, so that no stands. To change it, answer again." | Yes. See minor 1 |
| "You answered on another device after this. Answer here if you want to change it." | Not always: major 2 |
| "Off, not saved yet. No AI service gets your questions from this browser. ..." | Yes, but for major 1 |
| "We couldn't confirm that your answer was saved." | Yes, and it goes by itself on both pages |
| "On now." and "Off now." for Tilly | Yes: a no that holds here reads as off |

The consent words on the website, the phone's file and `docs/legal/07-consent-wording.md`: the same bytes as on `main`.

## 5. Tests that turn red

24 pieces were taken out one at a time, 21 on the website and 3 in the API, beside a control that stayed green. All 24 turn a test red.

## Findings

### Major

| # | Where | Trigger | Smallest fix | Tried | On `main` too |
| --- | --- | --- | --- | --- | --- |
| 1 | Ask page | An open privacy point: page and severity only. The hand-over does not name it, and the builder's random days cannot meet it | About three lines in one file. The orchestrator has it | Real browser and at random. The fix at random only: 308 days became 0 | Yes, and more there |
| 2 | Ask page and `/me/privacy` | An open privacy point, and a sentence that is then not so. It is the hand-over's known limit. The row calls it minor; by the brief's rule it is a major | Other words for the sentence (the owner's). The rest is a choice for the orchestrator | Real browser and at random | The question: yes, and more there. The sentence: no, it is new |

### Minor

| # | Where | Trigger | Smallest fix | Tried | On `main` too |
| --- | --- | --- | --- | --- | --- |
| 1 | `AskAnswer.tsx`, where the API's own no brings the card back | The card comes back without a reason. The person says yes, is refused once with the reason, and says yes again: two taps | Read the account's answer before the card is shown | Real browser | No |
| 2 | `tillyAnswer.ts`, `noSaved` and `saveNoAgain` | A yes with no reply from one browser, then a no there, then a yes in another browser: the later yes can be written over once by the older no. The person is asked once more. The new API refuses the lost yes by itself, so this second look may not be needed any more | Look at it again once the API is out | At random | No |
| 3 | `.handover/pxL1-fix4.md`, "Not counted" | It says that an unsaved no is left out only when no open page has seen it. The test also leaves out a case where one has | Mend the sentence with major 1 | Read | - |

## Tests

Tests: pass

The website, the two pages and what they use, then the builder's random days:

```
 Test Files  25 passed (25)
      Tests  345 passed (345)
 Test Files  1 passed (1)
      Tests  5 passed (5)
```

The API on a real database, in two parts. The first holds 6 tests of the checker's own, which are not in the repository:

```
 Test Files  4 passed (4)
      Tests  38 passed (38)
 Test Files  4 passed (4)
      Tests  38 passed (38)
```

The contracts, and the size with the build of the web app:

```
 Test Files  30 passed (30)
      Tests  379 passed (379)
First screens: 67 measured, 0 over 300.0 KB; biggest /takes at 295.0 KB.
```

The checker's own walks and random days are not part of "pass".

## Not checked

- The whole web suite and the whole API suite: the brief asks for what its points need. The hand-over has the web suite (3,540 passed).
- Lint and types apart from the web app's build, which checks its types.
- The browser walks with the real API. They used a stand-in; the API's rule was tested on its own.
- Storage refused altogether: at random only, not in a real browser.
- A real phone, a real screen reader, browsers other than Chromium.
- `main` was read, not run.

## Ready rows for `docs/OPEN-ITEMS.md`

The second one takes the place of the row "pxL1-fix4, known limit".

```
| pxL1 round 5, major 1 | `.review/pxL1-r5.md`; Ask page of the website | A privacy point in a rare case. It is on `main` too, and wider there. A small repair in one file was tried and works at random. The detail is with the orchestrator. | major by the check's rule, rare, small fix |
| pxL1 round 5, major 2 | `.review/pxL1-r5.md`; Ask page and `/me/privacy` of the website | A privacy point in a rare case, and one sentence that is then not so. The sentence needs other words. The detail is with the orchestrator. | major by the check's rule, rare, the owner's words |
| pxL1 round 5, #1 | `.review/pxL1-r5.md`; apps/web/app/(consumer)/ask/AskAnswer.tsx | When the API's own no brings the card back, the next yes is refused once with the reason, and the one after counts. Read the account's answer before the card is shown. | minor |
| pxL1 round 5, #2 | `.review/pxL1-r5.md`; apps/web/src/consumer/me/tillyAnswer.ts (`noSaved`, `saveNoAgain`) | A later yes from another browser can be written over once by an older no, so the person is asked once more. With the new API this second look may not be needed. | minor |
| pxL1 round 5, #3 | `.review/pxL1-r5.md`; apps/web/test/tilly-last-word.test.ts | The random days leave out one thing a person can do. Add it with the repair of major 1. | minor |
```

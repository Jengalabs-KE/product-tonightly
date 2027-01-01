# pxL1: the website asks before the first question goes to Tilly, check round 4 of 4, the last

Reviewed commit: `aac299dfe` (code tip `8f08319e8`), against `36ac58026` and `main` at `16cf127c3`. The join with `main` has no clash.
Blockers: 0
Majors: 3 (all 3 are on `main` too and wider there; none comes from this change)
Minors: 4
Tests: pass
Verdict: may it land: **yes**. By the brief's strict rule three majors are open. All three need a rare case, `main` has them in a wider form, and landing makes each one rarer. Waiting would keep the state where the website does not ask at all. Whoever lands it should know this and add the rows below.

The checker did not write the code and changed none. Made-up data only. The API was a stand-in that wrote down every request. This repository is public, so open privacy points stand here by page and severity only. The orchestrator has the detail.

## In short

- Both majors of round 3 are closed by their own triggers, in every ordinary form tried: two and three tabs, two devices, reload, Back, slow, lost and late replies, two taps, no locks in the browser.
- 0 questions went out before an answer.
- A yes is asked for once more after a yes with no reply, and then holds. It is not asked for again and again.
- No words of a person stay after the sign-in ends.
- The consent words and version are the same bytes as on `main`.

## 1. The last word

**At random, the checker's own model** (not the one in the repository). It plays tabs, two browsers, reloads, sign-outs, a second person, slow, lost, late and refused saves. Six set-ups, 3,000 days each. The judge is the person's last word when a question leaves.

| Set-up | Days | Days with a question from the same browser after a no |
| --- | --- | --- |
| Ordinary, one in four browsers without locks | 3,000 | 0 (the code of round 3: 178) |
| The same with sign-outs and a second person | 3,000 | 2, both by the way of major 1 |
| Four special set-ups | 12,000 | 437: majors 1 and 2 |

Questions on two devices are counted apart: major 1. The rules of `main` in the same model, with sign-outs and a second person: 3,132 questions were taken from the same browser after a saved no. With this change: 3.

After each day the line was good again and the person answered once more. Then every tab asked, also after a reload and after sign-out and in. In the first two set-ups 188,712 looks were made, 0 wrong: a yes was not asked for again, and a no held everywhere.

**In a real browser** (Chromium, the built web app, the real 15 and 30 seconds): 30 walks, 27 right, 3 wrong. The three wrong ones are majors 1, 2 and 3, one each.

## 2. The Privacy page and the card

| Case | Privacy page | Ask page | So? |
| --- | --- | --- | --- |
| No reply after 15 seconds | "We couldn't confirm that your answer was saved. Try again in a moment.", no "You haven't answered yet", also after a reload | The same line | Yes |
| The reply comes later | The switch shows it, the line goes, no reload | Asks once more | Yes. See minor 3 |
| A no that was lost, page open | "Off, not saved yet", gone within 33 s | The card | Yes. See minor 1 |
| A no, and only its reply was lost | Off, never called unsaved | The card | Yes. See minor 1 |
| A refused save | - | Says it, sends nothing | Yes |

Changed words on `/privacy` and `/privacy/app` read against the code: so.

## 3. The mark

It ends by itself when the no is saved. Two cases do not end by themselves: minor 2, and major 3. An answer on that browser ends both.

## 4. A shared computer

The words of a question were looked for in the page, the fields, the address, the history entry, the title and the browser's storage. The sign-in ended by itself, or by choice; then Back four times, somebody else signed in, Back four times again. A link had brought the words. Nothing found, 0 questions sent. Another person's mark or answer is never used or saved for them. The note that stays has no name and no account number.

## 5. Words, size, tests

- C-AI in the website's code, the phone's file and `docs/legal/07-consent-wording.md`: the same bytes as on `main`.
- Size, measured on the join with today's `main`: 0 over 300 KB. `/me/privacy` has 1.3 KB left.
- 28 pieces of the change taken out one at a time, beside a control that stayed green: 26 turn a test red. One of the other two changed nothing in 4,000 random days. The other is minor 4.
- Older tests, read line by line: none is weaker. One is stricter.

## Findings

### Major

| # | Where | Trigger | Smallest fix | Tried | On `main` too |
| --- | --- | --- | --- | --- | --- |
| 1 | Ask page | An open privacy point: page and severity only. The hand-over names it as a known limit, and it has a row. The row calls it minor; by the brief's rule it is a major, and it lasts longer than the hand-over says | Needs a server change | Real browser and at random | Yes |
| 2 | Ask page | An open privacy point: page and severity only | The orchestrator has it | Real browser and at random | Yes, and more there |
| 3 | Ask page and `/me/privacy` | An open privacy point: page and severity only. Named in round 2 and not counted there | The orchestrator has it. Small, one file | Real browser and at random | Yes in effect |

No fix was tried in this round.

### Minor

| # | Where | Trigger | Smallest fix | Tried | On `main` too |
| --- | --- | --- | --- | --- | --- |
| 1 | `PrivacyConsents.tsx:99`, `AskAnswer.tsx:342` | An answer is lost, or only its reply. The page finds out by itself that it is saved. The line "We couldn't confirm that your answer was saved" stays until a tap or a reload, also beside a switch that is right. Not a major: the line is about the tap, and the switch is right | Take the line away once the mark has gone | Real browser, both pages | An error line stays there too |
| 2 | `/me/privacy`: `tillyAnswer.ts:307`, `consentFlow.ts:42` | A no here was not saved, and then a yes was given on the phone. The page says "Off, not saved yet" and "Your other devices may not know yet" until the person answers here, though nothing will be saved any more | Another line for this case, the owner's words | Real browser | No: the line is new |
| 3 | `/me/privacy`: `PrivacyConsents.tsx:73` | After a late yes, or a yes on the phone within 10 minutes of a no here, the switch is on, and the Ask page still asks once more. Once only | Say it beside the switch, or accept it | Real browser | No |
| 4 | `tillyAnswer.ts:316` | A test gap: when saving a no again fails too, an open page tries once more after 30 seconds. Taken out, all tests stay green, and at random marks then stay for good (14 in 4,000 days, 0 with it) | One test | Taken out | No |

## Tests

Tests: pass

The tests that the points of this check need, on the reviewed commit:

```
 Test Files  22 passed (22)
      Tests  311 passed (311)
```

The same files on the join with `main`, in two parts side by side:

```
 Test Files  4 passed (4)
      Tests  129 passed (129)
 Test Files  18 passed (18)
      Tests  182 passed (182)
First screens: 67 measured, 0 over 300.0 KB; biggest /me/privacy at 298.7 KB.
```

The site's test of the app notice, on the join:

```
# tests 30
# pass 30
# fail 0
```

Types of the web app, and lint of the changed folders: no errors. The checker's own walks and random days are not part of "pass".

## Not checked

- The whole web suite: the brief asks for what its points need. The hand-over has it (3,495 passed).
- The size on the reviewed commit alone. The join holds all of it.
- The API's tests: this repair changed no API file.
- The browser walks with the real API. They used a stand-in.
- One of the special set-ups was played at random only, not in a real browser.
- A real phone, a real screen reader, browsers other than Chromium.
- `main` was played by its rules in the model, not run in a browser.

## Ready rows for `docs/OPEN-ITEMS.md`

The first one takes the place of the row "pxL1 repair of round 3, #1".

```
| pxL1 round 4, major 1 | `.review/pxL1-r4.md`; Ask page of the website, and the server | A privacy point that only the server can settle. It is on `main` too. The detail is with the orchestrator. | major by the check's rule, needs a server change |
| pxL1 round 4, major 2 | `.review/pxL1-r4.md`; Ask page of the website | A privacy point in a rare case. It was wider before pxL1. The detail is with the orchestrator. | major by the check's rule, rare |
| pxL1 round 4, major 3 | `.review/pxL1-r4.md`; Ask page and `/me/privacy` of the website | A privacy point in a rare case. It was there before pxL1 in effect. The detail is with the orchestrator. | major by the check's rule, rare, small fix |
| pxL1 round 4, #1 | `.review/pxL1-r4.md`; PrivacyConsents.tsx:99; AskAnswer.tsx:342 | "We couldn't confirm that your answer was saved" stays on the page after the answer was saved by itself, until a tap or a reload. Take it away with the mark. | minor |
| pxL1 round 4, #2 | `.review/pxL1-r4.md`; apps/web/src/consumer/me/tillyAnswer.ts:307; consentFlow.ts:42 | After an unsaved no here and a newer yes on the phone, the Privacy page says "Off, not saved yet" until the person answers here. Give this case its own line. | minor, the owner's words |
| pxL1 round 4, #3 | `.review/pxL1-r4.md`; PrivacyConsents.tsx:73 | The switch for Tilly can be on while the Ask page asks once more. Say so beside the switch, or accept it. | owner's choice |
| pxL1 round 4, #4 | `.review/pxL1-r4.md`; apps/web/src/consumer/me/tillyAnswer.ts:316 | No test turns red when an open page stops trying a no again after a second failure. Add one. | minor |
```

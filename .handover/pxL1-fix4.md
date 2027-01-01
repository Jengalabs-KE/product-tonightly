# pxL1-fix4: a person's last word about Tilly counts on every device, repair after round 4

Status: finished
Ran as: the model and effort named in the brief (effort: medium). No helpers.
Code tip: `0fa859cf6`; after it only this file changed. Start: `aac299dfe` joined with `main` at `16cf127c3`, and at the end with `main` at `d05640136`.

This repository is public. Privacy points stand here by page and severity only. The orchestrator has the detail.

**Order of release: the API goes out before the website.** The website sends a new field with a yes. An API without this change refuses a field it does not know, so nobody could say yes on the website until the API is there.

## What changed

| Point | Now |
|---|---|
| 1. Two devices (major 1) | A yes from the website says which answer of the account it rests on (`lastKnownAt`, optional, the server's own time). If a no was saved since, the API refuses the yes with its own code, `answered_since` (409), and saves nothing. The card comes back with the reason. The next yes counts. A no is never refused. Without the field all is as before. No database step was needed. |
| 2. Storage full or off (major 2) | A no in one tab is told to the other tabs at once (`BroadcastChannel`). It is sent at once and does not wait in the line. With the storage full, the tab itself keeps the note over a reload. `keepalive` was already on for this save; a test holds it now. |
| 3. The clock (major 3) | The note of a no holds the time of the last known answer of the account, from the server, and is compared with that. The browser's clock and the server's are never compared, also not in the other places where they were. |
| Minor 1 | "We couldn't confirm that your answer was saved" goes by itself, on both pages. |
| Minor 2 | The new line stands on `/me/privacy`, after "Off now." |
| Minor 3 | Accepted. It has a row. |
| Minor 4 | The test is there. |

Also mended, found on the way: while a yes from here was still out, a yes from another browser could be written over more than once. Now once at most.

The phone does not send the field: it would take more than one line. It has a row in `docs/OPEN-ITEMS.md`.

## Words, for the owner

| Where | Words |
|---|---|
| The card and `/me/privacy`, after a refused yes (new) | "You said no to this in the meantime, so that no stands. To change it, answer again." |
| `/me/privacy`, answered later on another device (the brief's words) | "You answered on another device after this. Answer here if you want to change it." |

The consent words and their version are byte for byte those of `main`.

## The join with `main`

One clash, in `PrivacyConsents.tsx`: `main` had given each switch "On now." or "Off now.". Both are kept. A no that holds in this browser always reads as off. A new test of `main` held the sentence "so Tilly still answers you on this website"; it has pxL1's sentence now, as the website asks first.

## Tests run

**The net**, `apps/web/test/tilly-last-word.test.ts`: 3,000 random days in each of five set-ups. The API is played by its new rule. The judge is the last word at a tap. At the end of each day every browser may ask once more, and then no more.

```
ordinary: 3000 days, 1466 end with a no; 22918 questions sent, 0 days wrong
two devices: 3000 days, 1483 end with a no; 22943 questions sent, 0 days wrong
full: 3000 days, 1478 end with a no; 25501 questions sent, 0 days wrong
refused: 3000 days, 1471 end with a no; 25783 questions sent, 0 days wrong
clocks off: 3000 days, 1456 end with a no; 22874 questions sent, 0 days wrong
```

- "clocks off": each browser is wrong by an hour or a day, either way.
- Counted on their own, not as wrong: questions that the API's own no stops (53 to 91 in a set-up), and lost noes that nobody can put in order (4 to 11, see Known limits).
- Not counted: with no storage, a no that the server does not have yet, in a page that was loaded after it, also when another open page has seen that no; and the 3 milliseconds until another tab is told. No tab was opened or closed in these days. (Sentence mended in pxL1-fix5, which counts both.)
- Other days played by hand: 12,000 more of "full" and 12,000 of "refused" on the final rules, 0 wrong. Such days first found one real gap (a reload with the storage full); it is closed and has a test.

**The whole web app, once on the final code, in two halves:**

```
 Test Files  130 passed (130)
      Tests  1634 passed (1634)
 Test Files  129 passed (129)
      Tests  1906 passed (1906)
```

Together 259 files, 3540 tests.

**The API, with a database** (172 migrations; the join at the end changed no API, contract or database file). First the consents and people, then Tilly, then the consent switch without a database:

```
 Test Files  6 passed (6)
      Tests  65 passed (65)
 Test Files  20 passed (20)
      Tests  203 passed (203)
 Test Files  1 passed (1)
      Tests  31 passed (31)
```

New there: `consent-last-word.test.ts`, 8 tests, one with a yes and a no at one moment, 80 times.

**Contracts:**

```
 Test Files  30 passed (30)
      Tests  379 passed (379)
```

**Size**, with the build of the web app:

```
First screens: 67 measured, 0 over 300.0 KB; biggest /takes at 295.0 KB.
```

Lint: contracts, API and web, no errors. Types: contracts, API, web, phone, admin and site, no errors. The API builds.

**Red without the change.** 27 pieces were taken out one at a time, beside a control that stayed green: 26 in the web app and the API's check. Four stayed green at first and have tests now. All 27 turn a test red.

**Older tests changed; none is weaker:**
- Three compare the whole saved answer, so they name the new field too (`ask-consent`, `said-no`, `privacy-tilly`).
- `ask-consent`, the lost no: its made-up account said "no answer" and held an old yes at the same time. Now it is a yes to older words. No check changed.
- `privacy-unknown`: the sentence above.
- The net: a question on two crossing devices, and one after a late yes, were counted on their own before. Now they count as wrong.

## Done when

1. Two devices: done.
2. Storage full or refused: done.
3. The clock: done.
4. Minors 1, 2 and 4: done. 3 is accepted.
- The counts are above, it is pushed, and no test, server or database runs any more.

## Known limits

- Ask page and `/me/privacy`, minor, privacy: a very rare case with a lost no and a yes from another device that this browser had not heard of. It has a row.
- The phone, minor, privacy: it does not send the field yet. It has a row.
- A quick no and then a yes in one browser, while the no is still being saved: the person is asked once more.
- No real browser walk in this round: a stand-in for the browser's tabs, locks and storage. No real phone.
- The branch name was given to this session. By decision 146 it should be renamed when it lands.

## What is left

- Release the API first, then the website.
- The owner reads the two lines above.

## Founder said

Nothing in this session.

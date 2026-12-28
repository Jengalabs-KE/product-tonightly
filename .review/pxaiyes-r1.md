# pxaiyes: a no that a person recorded holds on the server too, check round 1 of 3

Reviewed commit: `18148ce59`, against `origin/main` `1d172c4c4`. It sits straight on `main` (looked up again at the end), so the join with `main` is that same commit.
Blockers: 0
Majors: 0
Minors: 7 (3 from this work, 4 old or partly old)
Tests: pass
Verdict: may it land: **yes**

The checker did not write the code. Made-up data only, on local throw-away databases built from all 169 migrations. No outside host was called.

## 1. Every call to a model, walked in the code

| Call | Who reaches it today | After a recorded no |
| --- | --- | --- |
| Reading a question (`finder/classify.ts`) | `POST /ask` only | Refused before the words are read |
| Web search, and reading the pages it finds (`finder/router.ts`) | The same question | Refused with it. Finding 1 for a no that comes later |
| Speech to text (`stream.ts`, `transcribe`) | A question by voice, and help with a Take | Not listened to, note deleted |
| Help with a Take's words (`review/helper.ts`) | `POST /ask/take-drafts` only | Refused |
| Reading a sent-in event or place (`ask/reader.ts`) | Nobody. Only tests install a reader | Not looked at. A row is enough |
| Reading a member's message in a plan (`plan/manager.ts`) | Nobody. Nothing in the API or in the WhatsApp service uses that helper | Not looked at. A row is enough |
| Reading a venue's reply to a booking | Off by its own setting | The venue's words, not the person's |
| A hosted service that compares words, for search (`ask/runtime.ts:156`) | Off: no setting for it in our set-up files | **Not in the builder's table.** Finding 7 |
| Guest's question on a plan link, picks for a plan, ideas to pitch, search, feeds | On | No model. Rules and our own server |
| The night jobs (events, categories) | On | They read listings, not people's words |

- **Logs and counts.** A refused question leaves no run record, no stored words and no use of the daily limit. The API's own log holds no words. The burst limit counts the request, without words. The phone's own statistics count it: finding 5.
- **The two ways named "not held":** true, nothing calls them. A row is enough, because both rows say "before it is switched on".

## 2. The other side: is anybody refused without a recorded no?

No. Tried, all answered: no answer yet, a yes to older words, signed out, a web guest, another person on the same device as somebody with a no, and somebody with a no to four other permissions.

| Case | Rounds | Result |
| --- | --- | --- |
| A yes and a no saved together, both orders | 20 each | 40 of 40: the server's list, the last saved answer and the refusal agree |
| A question together with a no being saved | 20 | 20 refused. The next question was refused every time |
| A no while a voice note is heard | the builder's tests | Its words go no further, for a question and for a Take |
| A no while the answer is worked out | 1 | The answer goes on: finding 1 |
| A refused voice note | 3 notes, 2 people | Only that note is deleted. Somebody else's note is neither read nor deleted |

## 3. A failed or slow read of the record

**Failed.** Nothing goes out for anybody signed in, and nobody is told that they said no. Signed out goes on as before.

| Who | What they see |
| --- | --- |
| Ask page, phone | "I can't answer right now. You can still search our places and events.", with Try again |
| Tilly sheet, phone | "Tilly couldn't answer. Try again." |
| Website | The same sentence as the Ask page, as a warning |
| Help with a Take | "Help with writing is off for now. You can still write and post your Take yourself." |

A waiting voice note is deleted then too, as at a pause, so somebody with a yes records it again.

**Slow.** The look costs about 1.5 ms. 400 people at the same moment, one in ten saving an answer, on 10 connections: all done in 0.5 seconds, none failed. The wait is per person, so a busy evening does not stop Tilly. The wait has no limit of its own: finding 2.

## 4. What is drawn

Read in the drawn page's text and buttons, not in a browser or on a phone.

- **New phone build, Ask page and Tilly sheet.** The card asks again and nothing says "broke". "Allow", also tapped twice, sends the question once. When the yes cannot be saved nothing goes out, and the next "Allow" sends it once. In a chat the earlier answers stay. Signing out drops the question.
- **Older phone build.** The Ask page shows the server's words with the way back. The sheet shows its own fixed line. As the hand-over says; the row stands.
- **Website, Ask page.** The words and the link lead to the right list. The names of the pages and of the switch are the real ones on both apps.
- **Website, permissions.** Off and on again works, and turning off asks first. Somebody who never answered reads that Tilly still answers, and "Not now" is saved. That sentence is true. When a save fails, the switch goes back to what the server has. When the save arrived but its answer was lost, the page says error and shows the true state. When the list cannot be read, no switch is drawn.
- **Two tabs.** Off in one tab holds in the other. One case is wrong: finding 3.

## 5. Location

| Sent as | Signed out | Yes, also to older words | No, or never answered |
| --- | --- | --- | --- |
| nothing (older builds) | used | used | used, as today |
| `device` | used | used | left out |
| `area`, `map_pick` | used | used | used |
| empty, wrong word, capitals | refused, 400 | refused, 400 | refused, 400 |
| any good value without a point | no effect | no effect | no effect |

The rule is the feeds' own.

**A new build with an older API.** The phone uses this list only when the API has no search at all. Today's API has search and feeds, so with the API one version behind nobody sees a difference. Only an API without search would refuse the new word, and that list would then fail. "The API goes first" is right, and little hangs on it.

## 6. Tests, and who else reads the record

- 18 parts of the change were taken out one at a time (9 API, 5 phone, 4 website). Red 18 of 18.
- Older tests: one changed, the website's list with four titles in place of three. None weaker, none skipped.
- "The latest saved, by the order of saving": every reader in the API, the notices service and the database's present views and functions does the same. The apps compare times, but the list gives them one row for each permission, the latest saved, so they agree too.

## Findings

Lines are those of `18148ce59`.

1. [minor, main has it too, narrower now] `services/agents/src/finder/router.ts:415-416`; `apps/api/src/modules/ask/stream.ts:182`. A no that is saved while a typed question is being worked out: the web search still goes out, and the words are kept as after any question. The hand-over names it as a known limit; no row names the server's part. The window for the person's words is a few seconds. Leaving the Ask page on the website, or closing it on the phone, stops the web step already.
   Smallest fix, tried: look once more just before the web step (make `webOff` a question that is asked there), and leave the words out in `recordRun`, as for the microphone. After it no search went out and no words were kept. One older test gives `webOff` as a plain value and needs the new form.
2. [minor, new here; the same kind of wait is on main for other saves] `apps/api/src/modules/ask/said-no.ts:19`. The wait for an answer that is being saved has no limit. If one save ever hangs, that person's questions wait with it, each holds a database connection, and enough of them hold up everybody. A save is a few short steps, so this needs a fault in the database or the network. The phone gives up after 25 seconds; the website goes on waiting.
   Smallest fix, tried: a lock limit of 3 seconds in that transaction. The wait then ends as "cannot be read", and others were answered again.
3. [minor, new here] `apps/web/src/consumer/me/consentFlow.ts:114`. A page that was opened before Tilly was turned on elsewhere still shows her off. "Not now" there saves nothing, so the person reads a no while the yes stands.
   Smallest fix, tried: save every "Not now" to Tilly, also a second one. One new test expects the opposite and changes with it.
4. [minor, old] `apps/web/app/(consumer)/ask/AskAnswer.tsx:179`, `:184`; `apps/mobile/src/features/ask/model/liveTilly.ts:128`. When a sign-in has ended, the website asks the same words again as a visitor. The phone sends a question without the sign-in when it could not be renewed at that moment. The server then cannot know whose no it is. The website says that the food needs were not used, but not that the no was not. The server is right to answer a visitor.
   Smallest fix, not tried: the phone sends nothing without a sign-in while somebody is signed in; the website waits for a tap before it asks as a visitor. It belongs with the row "the website never asks".
5. [minor, old at a pause, new after a no] `apps/mobile/src/features/ask/AskScreen.tsx:170`; `apps/mobile/src/features/ask/anywhere/TillyAnywhere.tsx:147`; `apps/api/src/modules/ask/stream.ts:227`. A refused question is counted as asked in the phone's statistics, and again after "Allow". No words are in it.
   Smallest fix, not tried: do not send the `run` line before a refusal.
6. [minor, words] `apps/web/src/consumer/me/Me.tsx:145`. The refusal sends people to "Privacy and consents", and the line under that title names contacts, location and health facts, not Tilly.
   Smallest fix: add Tilly to that line.
7. [minor, old, off today] `apps/api/src/modules/ask/runtime.ts:156`. If the hosted service that compares words for search is ever set, search words from a guest's question on a plan link would reach it without a look at anybody's answer, and the words of the permission do not name that service. Questions to Tilly herself are held.
   Smallest fix: a row now; the look and the words before it is switched on.

## 7. Tests

On the reviewed commit, which holds today's `main`. The phone app ran first, with nothing beside it.

    phone, the whole app                             Test Files  192 passed (192)   Tests  3033 passed | 2 skipped (3035)
    website, all                                     Test Files  231 passed (231)   Tests  3056 passed (3056)
    API, ask, fresh database                         Test Files  20 passed (20)     Tests  189 passed (189)
    API, places, consents, privacy, today, trending,
      route table, coverage list, fresh database     Test Files  24 passed (24)     Tests  271 passed (271)
    API, consents module                             Test Files  1 passed (1)       Tests  31 passed (31)
    API, cost map and submissions                    Test Files  4 passed (4)       Tests  69 passed (69)
    contracts                                        Test Files  30 passed (30)     Tests  378 passed (378)
    cost map                                         Test Files  2 passed (2)       Tests  61 passed (61)
    First screens: 67 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.4 KB.
    types: api, web, phone (both), contracts, agents exit 0
    lint: api, web, phone, contracts, agents         exit 0

- The two skipped tests are older: pictures made only on request, and a script that needs a browser at a fixed place.
- No red test on the reviewed commit. One thing to know: `find-things.test.ts` goes red (12) when the ask tests run a second time on the same database, because it counts the places it added before. On a fresh database it is green (20). This work does not touch that file, so `main` has it too.
- The largest page has 0.6 KB left.

Not checked: how any of it looks in a browser. A real model, voice or search host. The console and the discovery service's own tests. The older phone build itself: only its way of reading the answer. Findings 4 and 7 are by reading, with one small trial for the phone's part of 4.

Needs a real phone: the card after a refusal on the Ask page and in the sheet, with the screen reader and with large text. A voice note that is refused, then "Allow", then recorded again.

## Ready rows for `docs/OPEN-ITEMS.md`

The builder's five rows are right and stay.

```
| pxaiyes round 1, #1 | `.review/pxaiyes-r1.md`; services/agents/src/finder/router.ts:415; apps/api/src/modules/ask/stream.ts (`recordRun`) | A no to Tilly that is saved while a question is being worked out does not stop the web search, and the words are kept. Fix, tried: look again just before the web step, and leave the words out in `recordRun`. | minor |
| pxaiyes round 1, #2 | `.review/pxaiyes-r1.md`; apps/api/src/modules/ask/said-no.ts:19 | The wait for an answer about Tilly that is being saved has no limit. Fix, tried: a lock limit of 3 seconds there; it then counts as "cannot be read". | minor |
| pxaiyes round 1, #3 | `.review/pxaiyes-r1.md`; apps/web/src/consumer/me/consentFlow.ts:114 | "Not now" to Tilly is not saved on a page that shows an older no while she was turned on elsewhere. Fix, tried: save every "Not now" to Tilly. | minor |
| pxaiyes round 1, #4 | `.review/pxaiyes-r1.md`; apps/web/app/(consumer)/ask/AskAnswer.tsx:179; apps/mobile/src/features/ask/model/liveTilly.ts:128 | When a sign-in has ended or could not be renewed, a question can go out as a visitor's, so the person's own no is not seen. Decide it with "the website never asks". | minor |
| pxaiyes round 1, #5 | `.review/pxaiyes-r1.md`; apps/api/src/modules/ask/stream.ts:227 | A refused question is counted as asked in the phone's statistics (no words), at a pause too. Fix: no `run` line before a refusal. | minor |
| pxaiyes round 1, #6 | `.review/pxaiyes-r1.md`; apps/web/src/consumer/me/Me.tsx:145 | The line under "Privacy and consents" does not name Tilly, and the refusal sends people there. | minor |
| pxaiyes round 1, #7 | `.review/pxaiyes-r1.md`; apps/api/src/modules/ask/runtime.ts:156; docs/legal/07-consent-wording.md (C-AI) | Before a hosted service that compares words for search is set: a guest's question on a plan link does not look at the answer about Tilly, and the permission does not name that service. Off today. | before it is switched on |
```

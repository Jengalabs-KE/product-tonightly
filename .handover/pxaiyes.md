# pxaiyes

Status: finished

Model and effort: as set in the brief (effort: medium). Not named here, as the repository is public and names no AI tool.
Started from main at 1d172c4c4.

## What changed

**1. Tilly on the server** (`apps/api/src/modules/ask/said-no.ts`, used by `stream.ts` and `routes.ts`)

- After a recorded no, a question gets the same kind of `error` line as at a pause, before the words are read. Nothing is searched, counted or recorded.
- Help with a Take's words is refused with 503, as at a pause.
- A waiting voice note is not listened to, and is deleted. A no saved while a note is being heard counts too: its words go no further.
- Only a recorded no refuses. No answer goes through, a yes to older words goes through, and signed out nothing changes.
- The line carries one new optional mark, `code: "consent_needed"`. Older builds skip it.

**2. The website: the line is added** (Me, Privacy and consents)

- It was a small change, because that list already had the pattern for contacts and location. It has the phone's title, line, permission words and version (`c-ai-1`). A test compares them with the phone and the legal text.
- Turning it on shows the words first. Turning it off asks first, as its neighbours do.
- The website never asks before a first question. So somebody without an answer reads that Tilly still answers there, and "Not now" is recorded, as on the phone. Without that they could not say no on the website.
- After a refusal the Ask page shows the server's words and a link to that list.

**3. Location** (`searchPlaces`, contract `PlaceSearchQuery`)

- Optional `pointFrom`, with the feeds' values and the feeds' rule: a `device` point is used only when the latest answer is a yes. So it is also left out for somebody signed in who never answered. The phone sends `device` only after a yes.
- Nothing sent: as today.
- The phone sends it in `apps/mobile/src/features/explore/hub/feeds.ts`, in both calls of that fallback.

**4. Answers in flight**

- The latest saved answer counts, by the order of saving, not by the clock. For Tilly an answer that is being saved at that moment is waited for.
- If the answer about Tilly cannot be read, nothing goes through for anybody signed in, because nobody knows who has a no. They see:
  - a question: "I can't answer right now. You can still search our places and events.", with Try again;
  - a Take: "Help with writing is off for now. You can still write and post your Take yourself."
- If the whole database is down, the request fails earlier with the general error, and nothing goes through.

## What the phone draws when the server refuses

| Build | Ask page | Tilly sheet |
| --- | --- | --- |
| New | The question goes back to wait, and the permission card asks again. No error. "Allow" sends it once; "Not now" sends nothing. | The same |
| Older | The server's message, with where to turn it on. "Try again" stands under it. | Its own fixed line, "Tilly couldn't answer. Try again.", the same as at a pause. The server cannot change that with this kind of answer. |

So on an older build's Tilly sheet the way back is not shown. It ends with the next build.

## Every way a person's words reach a model

| Way | Held after a no? |
| --- | --- |
| A question, typed or by voice, with its web search | Yes |
| Help with a Take's words, typed or by voice | Yes |
| A guest's question on a plan link | Not needed: rules only, no model |
| Tilly's picks for a plan, "Let Tilly pick" | Not needed: rules only, no words |
| Search and the feeds | Not needed: worked out on our own server, no model host |
| Uploading a voice note | Not refused. It goes to our storage only, and is deleted when it is refused or by the sweep |
| Sending in an event or a place | **Not held.** Nothing installs that reader today |
| The plan helper that reads a member's message | **Not held.** Nothing calls it today |
| WhatsApp (read only) | Fixed rules, no model. It stays off |
| Booking | A model may read the venue's reply, not the person's words. It stays off |

## Open rows

- "pxrows2-fix1, server check": closed, removed.
- "A question on its way": the server holds it **once it has the no**. It does not when the question reaches the server before the withdrawal. The row stays, with only that.
- New rows: the website never asks; submissions; the plan helper's message reader; the Tilly sheet at a pause.

## Words for the owner

New:

- Refused question, phone: "You turned Tilly off. To ask again, open Settings, then Permissions, and turn on "Tilly, the AI helper"."
- Refused question, website: "You turned Tilly off. To ask again, open Me, then Privacy and consents, and turn on "Tilly, the AI helper"." The link under it: "Privacy and consents".
- Refused help with a Take: "You turned Tilly off, so there is no help with writing. You can still write and post your Take yourself."
- Website, no answer yet: "You haven't answered yet, so Tilly still answers you on this website."
- Website, turning off: "Turn off Tilly?" / "Plansy stops sending your questions to the AI services. You can still explore places and plan with friends without Tilly." / "Turn off" / "Tilly is off."

On the website for the first time, in the phone's own words: "Tilly, the AI helper", its line, and the permission card.

## Red without its change

18 changes were taken out one at a time, and the tests went red each time: 10 in the API, 4 on the phone, 4 on the website.
Two phone tests only guard, and were green before: what an older build draws, and that the city centre is not marked as anybody's place.

Older tests: one changed. The website's list of permissions now has four titles, not three. None weakened or skipped.

## Tests run

Each on a fresh database where it needs one, 169 migrations.

    API, ask                                         Test Files  20 passed (20)   Tests  189 passed (189)
    API, consents module                             Test Files  1 passed (1)     Tests  31 passed (31)
    API, places, consents, privacy, today, trending,
      route table, coverage list                     Test Files  33 passed (33)   Tests  326 passed (326)
    phone: ask, me, settings, explore, search        Test Files  66 passed (66)   Tests  1109 passed (1109)
    website: me, ask, src/consumer/test              Tests  570 passed (570)
    contracts                                        Test Files  30 passed (30)   Tests  378 passed (378)
    cost map                                         Test Files  2 passed (2)     Tests  61 passed (61)
    First screens: 67 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.4 KB.
    types: api, web, phone (both), contracts         exit 0
    lint: api, web, contracts                        exit 0
    lint: phone, ask, me and explore folders         exit 0

After the phone run, one type in `tillyServerNo.test.tsx` was corrected; that file again: Tests 5 passed (5).

## Done when

- 1 to 4 closed with tests: yes. Named as left: the older build's Tilly sheet, and the rows above.
- Counts in the hand-over: above.
- Pushed, and no test running: yes.

## Known limits

- Nothing was looked at on a phone, a simulator or a browser.
- The API must go live before the new phone build. An older API refuses the unknown `pointFrom`, so that fallback list would fail.
- With its point left out, the plain list is not limited to near places and shows no distance.
- A no that arrives while the answer is already being worked out does not stop that answer.
- The largest page is 0.6 KB under the limit.
- The assigned branch's name does not follow the naming rule in the repository's rules file. Rename when landing.
- `STATUS.md` was not touched: the orchestrator lands the work.

## What is left

- Landing, by the orchestrator, and a look on a real phone.

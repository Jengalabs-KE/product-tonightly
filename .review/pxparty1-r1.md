# pxparty1: a host lets a guest in, and guests are told, check round 1

Reviewed commit: `0e393073e`, against `origin/main` `00cdd2d45`. It sits straight on `main` (looked up again at the end).
Blockers: 0
Majors: 2
Minors: 7 (5 from this work, 2 that `main` has too)
Tests: pass
Verdict: may it land: **no**. Both majors are words on the host's phone page. No address and no private answer reached anybody who should not have it.

The checker did not write the code. Made-up people only, on local throw-away databases built from all 169 migrations. Parties were switched on in the tests only.

## Majors

### 1. After a call-off the page says everyone gets a notice, and that is not always so

- **Where:** `apps/mobile/src/features/party/logic/guests.ts:75` (also `:61`, `:71`, `:77`).
- **Trigger:** the host calls a party off, and nobody on the list answered as a web guest. The page says "Everyone who said Going or Maybe gets a notice."
- **What happens:**

| Guest who said Going | What they get |
| --- | --- |
| Has the app, notices on | A notice |
| Turned this notice off, or all notices off | Nothing, and no line in Activity either |
| Has an account but never agreed to notices, or has no app | A line in Activity only |
| Already had three plan notices that day, and the party is on another day | A line in Activity only |

- **Why it matters:** the host believes everybody knows. A guest can travel to a party that is off. The hand-over names the first case as a known limit, but the words on the page still promise it.
- **Smallest fix:** promise less. For example: "Guests with the app get a notice, unless they turned notices off. Check with anyone who doesn't answer you." Do not name who turned them off. Worth adding: keep the line in Activity for a call-off, also when the notice is off.
- **Tried:** yes, on the API with one guest for each case, and the page's words with the same list. **Main too:** no. `main` tells nobody at all.

### 2. Told no: the page says the guest is told, and a web guest is not

- **Where:** `apps/mobile/src/features/party/ui/GuestList.tsx:33`; `apps/mobile/src/features/party/logic/useGuests.ts:92`.
- **Trigger:** the host refuses a guest who answered on the web, or takes one off the list who was already let in.
- **What happens:** the question says "They're told you can't fit them in", and the line after a refusal says "[Name] is told not this time." A web guest gets no notice. They learn it only if they open the link again. One who was let in may still have the address, and still plan to come.
- **Smallest fix:** for a guest of kind `guest`, use the call-off's own words: "[Name] answered on the web and gets no notice. Tell this guest yourself." For the others, say that a notice goes out, not that they were told. Add a test with a web guest.
- **Tried:** yes. The words on the phone page; the missing notice on the notice service. **Main too:** no, `main` has no such page.

## Minors

| # | Where | Trigger, and what a person sees | Smallest fix | Tried | Main too |
| --- | --- | --- | --- | --- | --- |
| 3 | `apps/api/src/modules/parties/routes.ts:382`, `:386` | A host turns a decision round twice before the notice went out, for example at night. The guest gets "You're in" twice at once | On a new decision, drop this guest's waiting "You're in" and "Not this time" for this party | yes | no |
| 4 | `apps/mobile/src/features/party/screens/Party.tsx:93` | The line is cut after the server took the call-off. The page says it is off, but the question stays open over it with "We can't reach Plansy right now". A second tap is safe | Close the question when the page reads that the party is off | yes | no |
| 5 | `apps/mobile/src/features/party/logic/useGuests.ts:48` | Two decisions on the way at once, and one answer is lost. "That didn't go through" can stand for up to 15 seconds, though the server took it. It then puts itself right | Read the list again when the last decision is back | yes | no |
| 6 | `apps/api/src/modules/parties/off.ts:30` | The check for a host who leaves runs before the check of who asks. Somebody else gets a different refusal than for a plan that does not exist. It gives no name, address or answer | Make the check inside `removeMember`, after the sign-in and only for the host | yes | no |
| 7 | `services/notify/src/catalogue.ts` (`party_cancelled`) | A party that starts before quiet hours end, called off the night before: the notice comes after the start. Same for ordinary plans | Owner's choice: let a call-off through when quiet hours end after the start | yes | yes, for plans |
| 8 | `apps/mobile/src/features/plan/screens/PlanHome.tsx:166`; `apps/web/src/consumer/plan/PlanHome.tsx` | A called-off party opened as a plan still offers "Bring it back", and says everyone is told. The server refuses it in clear words. Goes with the open row M3 | Close it with M3 | by reading | yes |
| 9 | `docs/OPEN-ITEMS.md` | The limits of the party reminder are only in the hand-over: it opens a page guests cannot open, and guests who said maybe do not get it | Add the row below | by reading | no |

## 1. Privacy

I called every read in the API's contracts, and every write that names a plan or a party, as each person: 3,754 calls, with the party on and after it was called off. Included: the data export (unzipped), Activity, plan pages, chat, the party's link and its messages.

| Person | Address or venue | Guest list, answers | Another guest's name |
| --- | --- | --- | --- |
| Stranger with the link; signed out; a sign-in that is not valid | no | no | no |
| Waits | no | own only | no |
| Refused | no | own only | no |
| Was let in, then said "can't" | no | own only | no |
| Let in, then blocked by the host | no | own only | no |
| Let in, then blocked the host | no | own only | no |
| Second host, then blocked by the host | no | no | no |
| Second host | yes, right | yes, right | yes, right |
| Let in | yes while it is on; no after the call-off | own only | only when the host shows who is going |

- The party's venue is also in the public search, Today and the place list, as for any listed place. Nothing there links it to the party.
- After a call-off a guest who was let in can still read the host's own messages. If the host wrote the address in one, it is still there. This is older and meant ("so they can read why").
- No notice held the address, the door code, the host's words or an answer. Its link opens the party's page.
- Party pages from the API are marked "do not store". The link card has the name, day and area only (by reading). The web keeps the preview for 30 seconds, and it has no address.
- **Known and open:** on the web, the open page of a guest who was let in keeps the address until a reload. The host's words "The address goes from every guest's page" are not true there until the web part is built.

## 2. The host's page

- The same answer twice: one decision and one notice. A second tap while one is on its way does nothing.
- Two phones: the second tap does not turn round a decision it had not seen, and says what happened.
- Line cut: a tap that failed is taken back with a word. One the server took is shown as taken. Exceptions: minors 4 and 5.
- The guest changes the answer at the same moment: six calls at once left one clear state. Somebody who can't come is not let in, and the row says so. A guest who left goes from the list with a line.

## 3. Notices

- All seven types are known and have words. A type missing from the list, and a new type nobody knows, each turned the tests red.
- One notice for each event to the right people; the exception is minor 3. The host and second host hear about answers; guests hear about themselves.
- The person's settings, quiet hours and blocks hold in both directions. What no longer fits is dropped.

## 4. Calling off

- Told: guests let in, those who wait, and those who said maybe. Not told: refused, can't come, or across a block. A second call-off tells nobody again.
- "Everyone in it was told" is gone for parties. The new words are not always true: major 1.
- The party's page offers no Undo. The plan's routes for calling off, leaving and bringing back refuse a party and change nothing. Only the plan's page still offers "Bring it back": minor 8.
- A host who deletes the account: guests are told, and the address goes.

## 5. Switch off

- With parties off, all 170 calls as the host and as a guest let in to party and plan routes with the party's IDs answered 404, and the party was unchanged. No list or Activity named it.
- Seven waiting party notices of six types: none was sent.
- No database step. 29 files changed, all in the parties, notice and phone party parts, the contract, the hand-over and `docs/OPEN-ITEMS.md`. The brief of pxparty1 is not in the repository, so its own list of named files could not be compared.

## 6. Tests

New tests red without their change: 16 rules broken on purpose, one at a time, 16 red.

| Part | Rules broken | Red |
| --- | --- | --- |
| API | plan route may end a party; host may leave it; the other phone's decision not looked at; list shows people across a block; call-off skips those waiting; list open to guests; same answer tells twice | 7 of 7 |
| Notices | a type missing; a new unknown type; the host's words in a notice; a notice fits anyone | 4 of 4 |
| Phone | page not read again; the guest's standing not sent; failed tap not taken back; web guests not named; called off through the plan route | 5 of 5 |

Older tests: five files changed, none weaker. `off.test.ts` and `api-written-types.test.ts` ask for more. `every-notice-opens.test.ts` lists the seven types with no web page exactly, and goes red when the web gets one.

Tests: pass

| What | Count lines |
| --- | --- |
| Whole phone app, once | `Test Files 195 passed (195)` · `Tests 3106 passed \| 2 skipped (3108)` |
| API: parties, plans-cancel, plans-restore, plans-late-close, plans-closed-place, plans-handover, plans-alone, guests/called-off; fresh database | `Test Files 12 passed (12)` · `Tests 208 passed (208)` |
| services/notify, database tests; fresh database | `Test Files 11 passed (11)` · `Tests 142 passed (142)` |
| services/notify, the rest | `Test Files 19 passed (19)` · `Tests 324 passed (324)` |
| services/notify, SQL tests | `total 27 checks, 0 failed, 0 files with problems` |

The first start of the phone app's tests did not count: the shared packages were not built yet on this machine. After the build it ran once, whole.

## Not checked:

- A real phone, a real push, a screen reader.
- The web app's tests, and its pages in a browser. The web part was read only.
- The rest of the API's tests, types and lint.
- WhatsApp: party notices never go there, by the list and its test.
- The guest's page on the phone was tried through its tests only, not with a live server.

## Ready rows for docs/OPEN-ITEMS.md

Leave out the first two when they are fixed before landing.

| Source | Where | What | Size |
| --- | --- | --- | --- |
| pxparty1 round 1, #1 | `.review/pxparty1-r1.md`; apps/mobile/src/features/party/logic/guests.ts:75 | After a call-off the host reads that everyone who said Going or Maybe gets a notice. A guest who turned notices off gets nothing; one without the app, or with three plan notices that day, gets only a line in Activity. Fix the words. Parties stay off until it is fixed. | major |
| pxparty1 round 1, #2 | `.review/pxparty1-r1.md`; apps/mobile/src/features/party/ui/GuestList.tsx:33; logic/useGuests.ts:92 | The host reads that a refused guest is told. A guest who answered on the web gets no notice, also one who was let in before. Name them, as after a call-off. Parties stay off until it is fixed. | major |
| pxparty1 round 1, #3 | `.review/pxparty1-r1.md`; apps/api/src/modules/parties/routes.ts:382, 386 | A decision turned round twice before the notice went out tells the guest "You're in" twice. Drop the waiting ones on a new decision. | minor |
| pxparty1 round 1, #4 and #5 | `.review/pxparty1-r1.md`; apps/mobile/src/features/party/screens/Party.tsx:93; logic/useGuests.ts:48 | When an answer is lost on the way, the call-off question stays open over a party that is off, and with two decisions at once "didn't go through" can stand for 15 seconds though it did. | minor |
| pxparty1 round 1, #6 | `.review/pxparty1-r1.md`; apps/api/src/modules/parties/off.ts:30 | The check for a host who leaves a party runs before the check of who asks, so others get a different refusal. No name or address. Move it into `removeMember`. | minor |
| pxparty1 round 1, #7 | `.review/pxparty1-r1.md`; services/notify/src/catalogue.ts (`party_cancelled`, `plan_cancelled`) | A party or plan that starts before quiet hours end and is called off the night before: the notice comes after the start. Let it through then? | owner's choice |
| pxparty1 round 1, #8 | `.review/pxparty1-r1.md`; apps/mobile/src/features/plan/screens/PlanHome.tsx:166; apps/web/src/consumer/plan/PlanHome.tsx | A called-off party opened as a plan still offers "Bring it back"; the server refuses. Close with major M3 of the parties walk. | minor |
| pxparty1 round 1, #9 | `.handover/pxparty1.md`, "Known limits"; services/notify/src/catalogue.ts (`party_reminder`) | The party reminder opens the plan page, which guests cannot open, is queued in two places, and does not reach guests who said maybe. Before parties go on. | minor |

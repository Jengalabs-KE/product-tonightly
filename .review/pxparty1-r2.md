# pxparty1-fix1: check of the repair, round 2 of 2

Reviewed commit: `2f34a690c`, the difference from `0e393073e`. `origin/main` is still `00cdd2d45`, and the branch sits on it.
Blockers: 0
Majors: 1
Minors: 2
Tests: pass
Verdict: may it land: **no**, not before one sentence on the host's phone page is changed (major 1). No address and no answer reached anybody who should not have it. Majors 1 and 2 and minors 3 to 6 of round 1 are closed.

The checker did not write the code. Made-up people only, on local throw-away databases built from all 169 migrations. Parties were on in the tests only.

## Majors

### 1. "There is nobody for you to tell", while a guest still believes they are in

- **Where:** `apps/mobile/src/features/party/logic/guests.ts:78`, with the filter at `:72`.
- **Trigger, in general words:** a guest was let in and knows it. The host then says "Not this time", and calls the party off while that notice is still held back, for example in quiet hours. Nobody else on the list said Going or Maybe.
- **What happens:**

| Who | What they get or read |
| --- | --- |
| The guest, also with the app and all notices on | No notice and no new line. The last word in their Activity is still "You're in". |
| The host, before and after the call-off | "Nobody on your guest list said Going or Maybe, so there is nobody for you to tell." |
| The same page, a little lower | The guest's row says "Going · You said not this time". |

- **Why it matters:** the guest can travel to a party that is off, and the host reads that nobody needs a word. The first half of the sentence is also not true for any list where the only Going or Maybe guests were told no.
- **What was known:** the hand-over names the missing notice as a limit and says "The host is asked to check." That is so when the guest is taken off the list. At the call-off the page says the opposite. This kind of guest is not in the table (its row 4 names K8 only).
- **Smallest fix:** keep this sentence only when nobody on the list said Going or Maybe, those told no included. When the only ones were told no, say for example: "The guests who said Going or Maybe were told no by you. A notice may not have reached them. Check with anyone you took off the list." Add a test with one such guest. Better, and it also closes the open row about the lost notice: send the call-off to a guest whose "no" after being let in had not gone out.
- **Tried:** yes, on the API with nine kinds of guest (none got a notice or a new line) and on the phone page. **Main too:** no, `main` has no such page.

## Minors

| # | Where | Trigger, and what a person reads | Smallest fix | Tried | Main too |
| --- | --- | --- | --- | --- | --- |
| 1 | `apps/mobile/src/features/settings/Data.tsx:32`; `apps/mobile/src/features/party/logic/useGuests.ts:115` | Sentences 15 (delete my account) and 9 (spoken after a no) say "Guests with the app get a notice, unless they turned notices off." and stop there. A guest who never said yes to notices, or had three that day, has turned nothing off and gets only a line in Activity. The table says "True" for them. | Add "It can come later or show only in Activity.", as in sentences 1 and 6 | yes: the server for both, the words of 9 by the test, of 15 by reading | no; `main` says "those coming are told" for 15 |
| 2 | `services/notify/src/api.ts:122` | The note above the Activity list still says that what a person turned off is never in it. Two party notices now are. Only a note in the code. | One line, as the README has it | by reading | no |

## 1. The table of sentences

**Whole?** Searched: the phone's party pages, Settings, the server's answers for parties and plans, the notices, and the website's party pages. No sentence that says who is told is missing. Not in the table, and harmless because they promise nothing: "They answered again. Have another look.", "[Name] changed the answer: ...", "That didn't go through for [Name].", "The link is off. People who answered keep their place.", and the notice "[Name] wants to come to [party]. Let them in?". One kind of guest is missing: major 1.

**True?** Each kind tried once on the API, with the host's words made from the same guest list:

| Guest | Call-off: notice / line | No after let in: notice / line | Host's words true |
| --- | --- | --- | --- |
| K1 the app, notices on | 1 / 1 | 1 / 1 | yes |
| K2 this notice off | 0 / 1 | 0 / 1 | yes |
| K3 all notices off | 0 / 1 | 0 / 1 | yes |
| K4 no app; never a yes to notices | 0 / 1 | 0 / 1 | yes; 9 and 15 not (minor 1) |
| K5 three plan notices that day | 0 / 1 | 0 / 1 | yes; 9 and 15 not (minor 1) |
| K6 quiet hours | 1 in the day, 0 at night / 1 | the same | yes |
| K7 answered on the web | 0 / 1, no app to see it in | the same | yes, named |
| K8 a block, either side | 0 / 0 | 0 / 0 | yes, it speaks of the list only |
| K9 the web page still open | by reading | by reading | yes |
| New: let in, told no, then called off before the no went out | 0 / 0 | - | **no: major 1** |

On the phone page: an app guest let in, a web guest let in, a web guest told no, one who can't come, and the new kind. Sentences 1, 2, 4, 5, 6 and 8 stood as in the table. Sentence 19 (a party opened as a plan) is still open and has its row.

## 2. Minors 3 to 6 of round 1

| # | Trigger of round 1 | Now |
| --- | --- | --- |
| 3 | A decision turned round twice before the notice went out | Closed. One "You're in" goes out. Another party's, another guest's and a sent one stay. |
| 4 | The line is cut after the server took the call-off | Closed. The question went in under a tenth of a second. When the server did not take it, the question stays with its word, as it should. |
| 5 | Two decisions at once and one answer lost | Closed. The wrong word was gone at once when the last answer was back, not after 15 seconds. |
| 6 | Somebody else asks for the host to leave | Closed. A guest let in, a stranger, somebody signed out and a sign-in that is not valid read what they read for a plan that does not exist. |

## 3. The line in Activity with the notice off

- It holds the party's name, the day and the link to the party's page. No address, door code, answer, or other person's name.
- It is there once, also after a second delivery run. It was never sent to a phone.
- With a block, from either side, there is no line. A later block takes it away.
- "Not this time" to somebody who was never let in leaves no line. A guest let in after all loses the old one.
- The new fact in the notice, `wasLetIn`, is about the guest alone. Activity does not show it.

## 4. Privacy again

1,728 calls, with the party on and after the call-off: every read in the contract that names a plan, a party or its link, every read with no ID, and the writes this commit touches (deciding on a guest, both ways to call off, leaving and removing). As twelve people: let in, waits, refused, let in and then refused, can't come, blocked by the host, blocked the host, two with notices off, a stranger, signed out, and a sign-in that is not valid.

- Address, door code and venue: only the two guests let in, only while the party was on.
- Another guest's name, ID or answer: nobody.
- No write changed the party. No call ended in a server error.
- After an account of a host is deleted, the address is gone for a guest who was let in.

## 5. Tests

**Red without their change** (new tests, old source put back):

| Part | Count line |
| --- | --- |
| Phone (`guestList`, `deleteWords`) | `Tests 20 failed \| 20 passed (40)` |
| API (`let-in`) | `Tests 6 failed \| 9 passed (15)` |
| Notices (`db/parties`) | `Tests 6 failed \| 25 passed (31)` |

These are the same numbers as in the hand-over. Eleven rules broken on purpose, one at a time, 11 red:

| Part | Rules broken | Red |
| --- | --- | --- |
| Notices | every switched-off "no" leaves a line; no line for a switched-off call-off; Activity ignores a block with the host | 3 of 3 |
| API | the older decision is not dropped; a sent one is dropped; another party's is dropped; `wasLetIn` not sent; the host may leave the party as a plan | 5 of 5 |
| Phone | the question stays over a party that is off; no reading when the last decision is back; a refused web guest is not named | 3 of 3 |

No test covers major 1.

**Older tests:** none weaker. `let-in`, `guestList` and `deleteWords` changed words only and still check whole sentences. The pretend server can hold back one guest's decision.

Tests: pass

| What | Count lines |
| --- | --- |
| Whole phone app, once | `Test Files 195 passed (195)` · `Tests 3122 passed \| 2 skipped (3124)` |
| API: parties (5 files) and guests/called-off; fresh database | `Test Files 6 passed (6)` · `Tests 84 passed (84)` |
| API: plans-cancel, plans-restore, plans-late-close, plans-closed-place, plans-handover, plans-alone; a second fresh database | `Test Files 6 passed (6)` · `Tests 129 passed (129)` |
| services/notify, database tests; fresh database | `Test Files 11 passed (11)` · `Tests 163 passed (163)` |
| services/notify, the rest | `Test Files 19 passed (19)` · `Tests 324 passed (324)` |
| services/notify, SQL tests | `total 27 checks, 0 failed, 0 files with problems` |
| Types: contracts, notify, API | clean |
| Lint: the API's changed files | clean |

One run did not count. The six plan files first ran with a wrong setting of mine, on one database with another test run, and had one red (`1 failed | 128 passed (129)`, a count of all notices). On a database of their own they passed whole.

## Not checked:

- A real phone, a real push, a screen reader.
- The website's tests and its pages in a browser. Its words were read only.
- The data export was not called again. This commit does not touch it.
- The rest of the API's tests; the phone's types and lint.
- A host's deletion was tried by the database step that ends the party, not by waiting seven days.

## Ready rows for docs/OPEN-ITEMS.md

Leave out the first when it is fixed before landing.

| Source | Where | What | Size |
| --- | --- | --- | --- |
| pxparty1 round 2, major 1 | `.review/pxparty1-r2.md`; apps/mobile/src/features/party/logic/guests.ts:72, 78 | When the only guests who said Going or Maybe were told no, the host reads at a call-off that there is nobody to tell. A guest who was let in before may not have had the no yet, and gets no word of the call-off either. Change the sentence, or send them the call-off. Parties stay off until it is fixed. | major |
| pxparty1 round 2, minor 1 | `.review/pxparty1-r2.md`; apps/mobile/src/features/settings/Data.tsx:32; apps/mobile/src/features/party/logic/useGuests.ts:115 | Two sentences say that guests with the app get a notice unless they turned notices off. Some get only a line in Activity. Add "It can come later or show only in Activity." | minor |
| pxparty1 round 2, minor 2 | `.review/pxparty1-r2.md`; services/notify/src/api.ts:122 | The note above the Activity list says that what a person turned off is never in it. Two party notices now are. | minor |

# pxparty3, review round 1

Round: 1 of 2
Reviewed commit: 9bb9297c1e173fea8819b80f6c5c113914431cb7, against 55539472e and against main at 62f5eddc1
Blockers: 0
Majors: 1 (older than this change: it is in the starting point 55539472e; main at 62f5eddc1 does not have it)
Minors: 1 (older than this change; main has it too)
Tests: pass
Verdict: may it land: **yes**. Every sentence was so in every case tried, and no pair of answers at the same moment gave out too many places. The major is not made or made worse by this work, but it reaches main with the work this branch stands on (see "For landing"). It must be fixed before parties are switched on.

The reviewer did not write this change. Report only: no code was changed. Made-up people only. Parties stay switched off. "Tried" means: tried in a copy that was thrown away.

## Findings

### Major

1. [major, not from this change; in the starting point, not on main] `apps/api/src/modules/parties/routes.ts:100` (`goingExcept`, the count behind the limit); `apps/api/src/modules/privacy/routes.ts:197`. **More places can be given than there are.**
   - Trigger, in general words: a guest's places stop counting for a while, others take them, and then the first guest's places count again. Nothing looks at the limit at that moment.
   - Seen: a party for 2 had 4 people let in. Each of them was told they are on the list. The starting point gave the same result (tried). Main does not: its `goingExcept` has no line that leaves those places out, so they stay taken (read in the code, not run). The line came with 55539472e.
   - Later answers are right again: a new guest is told the party is full, and it is.
   - Smallest fix: at the moment the places come back, behind the party's lock, compare with the limit. If there is no room, the guest waits for the host again (`accepted = false`). About ten lines.
   - Tried: the party for 2 then had 2 people let in, and the party tests (79) and the privacy tests (13) stay green. Not tried: a notice to the guest and the host. The words are for the owner.
   - Another way: keep counting the places until they are gone for good, as main does. Then the count and the host's list must say the same again. Not tried.

### Minor

2. [minor, main too, not from this change] `apps/api/src/modules/parties/routes.ts:339` (`accepted = before?.accepted ?? ...`). **A guest can go on waiting at a party that no longer asks for approval.**
   - Trigger: the host switches approval off while there is too little room for a waiting guest. Room comes later, or the guest asks for fewer places. The guest still waits, and a new guest can take the place.
   - Nothing false is said: the page says that the host has not let them in yet, and the host can still let them in. The guest does not hear how many places are left.
   - Smallest fix: when no approval is asked, treat the new answer of a waiting guest as a first answer (count it, and let the guest in or say how many are left). The update of the row must then set `accepted` too. Not tried.

## 1. Each sentence, by its trigger

The API was asked directly, on a database built from all 171 migrations.

| Case | Answer | So? |
| --- | --- | --- |
| 5 left, 6 asked, guest by link | Only 5 places are left. | yes |
| The same, a member | Only 5 places are left. | yes |
| Exactly as many as are left | taken | yes |
| 0 left, guest or member | This party is full. | yes |
| Has 2, asks for 4, 1 left | Only 1 more place is left. | yes |
| Has 2, asks for 3, 1 left | taken | yes |
| Has all the places, sends the same again | taken | yes |
| Has places, asks for one more, none left | This party is full. | yes |
| Said Maybe, now Going for 6, 5 left | Only 5 places are left. | yes: a Maybe holds no place |
| Said Can't go, now Going for 4, 3 left | Only 3 places are left. | yes |
| Limit set below who is coming: the same or fewer | taken | yes (before: "This party is full.") |
| Limit set below who is coming: gives up the places, then asks for 3, 1 left | Only 1 place is left. | yes |
| Approval on, new guest asks for more than are left | waits, no refusal | yes, as before; an owner's choice is open for it |
| Approval on, host lets in 6, 3 left | Only 3 places are left, and they need 6. | yes |
| Approval on, host lets in, 0 left | The party is full. | yes |
| Approval on, a guest already let in asks for more, 0 left | This party is full. | yes |
| The host, or a second host, answers their own party | You're hosting this party. | yes |

Pages: the web guest page shows the sentence as it comes, and the form stays open. The phone shows it to the host after the guest's name.

## 2. Answers at the same moment

160 pairs in one run, and 160 in a run before it, through two copies of the API with their own connections. Each result was compared with the two possible orders, one after the other: who got in, the number of places given, and the exact sentence.

- Kinds: two new guests; two guests who have places; one of each; the same guest twice; one leaves while one asks; the host lets in two; the host lets one in while another asks for more; the host changes the limit while a guest asks.
- More places than there are: 0. A wrong "full" or a wrong number: 0.
- The check itself works: with the party's lock taken out, 28 of 160 pairs gave too many places. With the guest's own places not counted, 31 of 160 sentences were wrong.

## 3. What the number tells about other guests

Nothing more about a guest. The page already shows how many are going to everybody with the link, and the number left is the host's limit minus that count.

- So a guest who is refused can work out the host's limit. The task asks for this number. A guest could find it before too, by asking for fewer and fewer.
- It is only said when more are asked for than are left, so it is never above 5.
- Blocked by the host, told no, or a new guest with the link off: the same answer as before, with no number.
- A guest, or a second host, who shares a block with somebody on the list: the number fits the count their page shows today. It adds no hint.

## 4. Older apps

They read it rightly. The status (409), the code (`plan_full`) and the shape of the answer are as before. Only the words changed.

- Web: the code that shows an error, and the guest page, are the same on main as here. They show the server's words.
- Phone: main's phone app sends neither of the two requests, so it never meets the sentence.
- No app reads the words to decide something. Read in the code; no old build was opened.

## 5. Parties stay off

The change touches no switch, setting, notice or database step. With the setting empty, every party address still answers as if it did not exist. The "off" tests of the API, web, phone and shared package are green.

## 6. The new tests

- The 4 new API tests are red with the old routes file. The one about two answers at once is also red with the lock taken out. The one about a second answer is also red when the guest's own places are not counted.
- The 2 new web tests and the new phone test are red when the page or app says "full" itself.
- Older tests: none changed. The change only adds lines to the three test files.

## Tests: pass

On 9bb9297c1. API, `vitest run` on the 5 files in `test/parties`:

    Test Files  5 passed (5)
          Tests  79 passed (79)

Web, `app/(guest)/party/_tests` and `app/(guest)/_tests/party.test.ts`:

    Test Files  7 passed (7)
          Tests  158 passed (158)

Phone, `src/features/party`:

    Test Files  6 passed (6)
          Tests  91 passed (91)

Shared package, the parties switch:

    Test Files  1 passed (1)
          Tests  2 passed (2)

Red without their change (new and old tests of the file, plus this review's own probe of 2 in the API runs):

    API, old routes file:          Tests  5 failed | 31 passed (36)   (4 new tests, 1 probe)
    API, no lock:                  Tests  2 failed | 34 passed (36)   (1 new test, 1 probe)
    API, own places not counted:   Tests  2 failed | 34 passed (36)   (1 new test, 1 probe)
    Web, page says "full" itself:  Tests  2 failed | 98 passed (100)  (the 2 new tests)
    Phone, app says "full" itself: Tests  4 failed | 38 passed (42)   (the new test, 3 older ones)

Lint of the changed files: passed in all three. Types of the API: no error in the change (the one error was in this review's own probe file).

## Not checked:

- No browser, phone or old build was opened.
- Types of the web and phone apps were not run again. Only test files changed there.
- The website's tests: the change does not touch it.
- A block made at the very moment of an answer.
- More than two answers at once.

## For landing

- It merges with main without a conflict.
- `.handover/pxparty3.md` says that main has moved one commit past the starting point. It is the other way round: 55539472e is 6 commits ahead of main (62f5eddc1). Landing this branch brings those 6 too, and finding 1 with them. Parties are off, so nobody meets it.

## Ready rows for docs/OPEN-ITEMS.md

| pxparty3-r1, 30 Dec 2026 | `.review/pxparty3-r1.md`, finding 1; apps/api/src/modules/parties/routes.ts (`goingExcept`); apps/api/src/modules/privacy/routes.ts | A guest's places that stopped counting for a while can count again after others took them, so more people are let in than the host's limit. Look at the limit at that moment, behind the party's lock; with no room, the guest waits for the host. Came with 55539472e, before pxparty3. **Must be fixed before parties are switched on.** | major |
| pxparty3-r1, 30 Dec 2026 (main too) | `.review/pxparty3-r1.md`, finding 2; apps/api/src/modules/parties/routes.ts (`rsvpParty`) | A guest who was waiting when the host switched approval off, with too little room, goes on waiting when there is room, while a new guest can walk in. Treat their next answer as a first answer. | minor |

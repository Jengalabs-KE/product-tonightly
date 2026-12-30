# pxparty1-fix2: short check of the one extra repair

Reviewed commit: `d7a7ee7c3`, against `2f34a690c` and `origin/main` (`d9959bbac`). The branch holds `main` up to `31dbdfcc9`. That join changed nothing by itself, and today's `main` joins without a conflict.
Blockers: 0
Majors: 0
Minors: 3 (none new with this change)
Tests: pass, with one red that is not from this change (see "Tests")
Verdict: may it land: **yes**. Parties stay switched off, as before.

The checker did not write the code. Made-up people only, on local throw-away databases built from all 170 migrations. Parties were on in the tests only.

## 1. Is each point of round 2 closed by its own trigger?

| Round 2 | Now | How it was tried |
| --- | --- | --- |
| Major 1, the guest: let in and knows it, then told no, then the party is called off before that no goes out | **Closed.** The guest gets "Party called off" once, and never the late no. | A check of my own, on the API with real delivery. Four kinds of guest: notices on (a notice and a line); this notice off, all notices off, no app (a line only). |
| Major 1, the host's words | **Closed.** Before and after the call-off: "The guests who said Going or Maybe were told no by you. A notice may not have reached them. Check with anyone you took off the list." "Nobody for you to tell" is not shown. | The same runs, with the host's words made from the server's own guest list. The page itself by the repair's test. |
| Minor 1, sentences 9 and 15 | **Closed.** Both now add "It can come later or show only in Activity." | The repair's tests, which check the whole sentences. |
| Minor 2, the note above Activity | **Closed.** It names the two party notices that are kept. | By reading. |

The same check on the old source: `Tests 5 failed | 1 passed (6)`. On this commit: `Tests 6 passed (6)`.

## 2. Did this change break or open anything?

Nothing found. Tried on the API with real delivery:

| Guest | Gets | Right |
| --- | --- | --- |
| Let in and told no, and that no was delivered | no call-off | yes |
| Let in without asking the host, then told no, not delivered | the call-off | yes |
| Told no by a second host | the call-off | yes |
| Let in and told no before either notice went out | the call-off only | yes |
| Never let in, told no, not delivered | nothing (minor 3) | as before |
| A block made after the call-off, before delivery | nothing, and no line | yes |
| Still let in | the call-off, once, as before | yes |
| Two hosts call it off at the same moment | each guest gets one | yes |

- **Address:** the new guest's page, Activity and the notice hold no address, door code or venue. The new mark inside the notice (`noNotSent`) is not in any of the three.
- **Other party notices:** the exception is for the call-off alone. A refused guest still gets no "You're in", change or message.
- **Main too:** `main` has neither the host's guest page nor these party notices, so nothing that was right there has changed.

## Findings

No major. Three minors, none of them caused by this change.

| # | Severity | Where | Trigger | Smallest fix | Tried | Main too |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | minor | `apps/mobile/src/features/party/logic/guests.ts:73`, `:87` | An app guest was let in and then told no. All the others who said Going or Maybe answered on the web. At a call-off the host reads only the web guests' names, and is not asked to check with the app guest, who may get only a line in Activity. Nothing the host reads is untrue. The hand-over names this limit, but it has no row. | When somebody on the list was told no, add "Check with anyone you took off the list." | yes | no, `main` has no such page; the same at `2f34a690c` |
| 2 | minor | `supabase/migrations/20261202130000_b31_01_parties.sql:90-93` | A party ends because its host's account is deleted, while a guest's no after being let in still waits. That guest gets neither. By reading, today only a second host could say no so late, and the app has no way to add one. | The same rule as in `letInAndNotToldNo`, in this database step, before second hosts open. | yes, by the database step itself | **main too** |
| 3 | minor | `apps/api/src/modules/parties/jobs.ts:76` | A guest who was never let in is told no, and the party is called off before that no goes out. They get neither, and their Activity stays empty. The party's page does say it is off. The hand-over says so, as a choice. | Leave it, or drop the "had been let in" condition. | yes | no, on `main` nobody gets these party notices; the same at `2f34a690c` |

## Tests: pass

| What | Count lines |
| --- | --- |
| Whole phone app, once | `Test Files 1 failed \| 194 passed (195)` · `Tests 1 failed \| 3125 passed \| 2 skipped (3128)` |
| The one red file alone, three times | `Tests 7 passed (7)`, each time |
| The same file with the source from before the change, three times | `Tests 7 passed (7)`, each time |
| API: parties (5 files), guests/called-off; fresh database | `Test Files 6 passed (6)` · `Tests 88 passed (88)` |
| API: plans-cancel, plans-restore, plans-late-close, plans-closed-place, plans-handover, plans-alone; a second fresh database | `Test Files 6 passed (6)` · `Tests 129 passed (129)` |
| services/notify, database tests; fresh database | `Test Files 11 passed (11)` · `Tests 173 passed (173)` |
| services/notify, the rest | `Test Files 19 passed (19)` · `Tests 325 passed (325)` |
| services/notify, SQL tests | `total 27 checks, 0 failed, 0 files with problems` |
| Types: contracts, API, notify, phone | clean |
| Lint: notify whole; API: the parties files; phone: party, settings, `deleteWords` | clean |

**The one red:** `apps/mobile/src/features/search/__tests__/premium.test.tsx`, "dims, without shrinking the full-width card". It waits for a press to fade a card on the search page. This change touches neither the search page nor that test. It looks like a test that depends on how busy the machine is. The whole app was not run a second time. All party and settings tests in that run passed.

**Red without the change**, with the old source put back. The numbers are the same as in the hand-over:

| Part | Count line |
| --- | --- |
| API (`let-in`) | `Tests 3 failed \| 16 passed (19)` |
| Notices, real tables (`db/parties`) | `Tests 9 failed \| 32 passed (41)` |
| Notices, rules (`party-notices`) | `Tests 1 failed \| 23 passed (24)` |
| Phone (`guestList`, `deleteWords`) | `Tests 5 failed \| 39 passed (44)` |

**Rules broken on purpose, one at a time: 8 of 8 red.** API: the oldest no counts, another party's no counts, a no on its way does not count, the mark is not sent. Notices: a guest who can't come gets it, the exception holds for every notice. Phone: those told no do not count for the sentence, the new words are missing after a no.

**Older tests:** none weaker. Two changed in words only and still check the whole sentence. The older test that a refused guest gets no call-off stands as it was.

One start did not count: the two API runs first stopped before any test, because the shared packages were not built yet.

## Not checked:

- A real phone, a real push, a screen reader.
- The web app and the website. This change does not touch them.
- The rest of the API's tests.
- The no being sent at the very moment of the call-off. The hand-over says the guest can get both; that is by reading.
- The points of rounds 1 and 2 that this change does not touch.

## Ready rows for docs/OPEN-ITEMS.md

| Source | Where | What | Size |
| --- | --- | --- | --- |
| pxparty1 round 3, #1 | `.review/pxparty1-r3.md`; apps/mobile/src/features/party/logic/guests.ts:73, 87 | At a call-off, when all others who said Going or Maybe answered on the web, the host is not asked to check with an app guest they took off the list. Add "Check with anyone you took off the list." | minor |
| pxparty1 round 3, #2 | `.review/pxparty1-r3.md`; supabase/migrations/20261202130000_b31_01_parties.sql:90 | When a host's account is deleted, a guest who was let in and then told no, and has not had that no yet, hears nothing. Give it the rule of `letInAndNotToldNo`. Main too. Before second hosts open. | minor |
| pxparty1 round 3, #3 | `.review/pxparty1-r3.md`; apps/api/src/modules/parties/jobs.ts:76 | A guest who was never let in, told no, and the party called off before that no went out: neither comes. The party's page says it is off. Leave it, or send the call-off. | minor; owner's choice |
| pxparty1 round 3, tests | apps/mobile/src/features/search/__tests__/premium.test.tsx ("dims, without shrinking the full-width card") | Red once in a whole run, green alone six times of six. It depends on how busy the machine is. The same file is on main. | minor |

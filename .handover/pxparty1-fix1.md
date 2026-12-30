# pxparty1-fix1: no word promises that a guest was told

Status: finished
Ran as: opus, effort medium. On the branch this session was assigned, from `0e393073e`. Parties stay switched off; the tests switch them on for themselves. No database step.

Majors 1 and 2 and minors 3, 4, 5, 6 and 9 of `.review/pxparty1-r1.md` are closed. Minors 7 and 8 stay rows. **Parties must stay off:** the web part and M3 to M6 are still open.

## What each kind of guest gets

For a call-off, and for "Not this time" after they were let in. Tried on the real tables (`services/notify/test/db/parties.test.ts`).

| # | Guest | Notice | Line in Activity |
| --- | --- | --- | --- |
| K1 | The app, notices on | yes | yes |
| K2 | This notice off | no | yes (new) |
| K3 | All notices off | no | yes (new) |
| K4 | Account, but no app or no yes to notices | no | yes |
| K5 | Three plan notices that day, party on another day | no | yes |
| K6 | Quiet hours | later, when they end | when the notice comes |
| K7 | Answered on the web | no | a line, but they have no app to see it in |
| K8 | Across a block | no | no |
| K9 | The web page still open | as K7 | the page keeps the address until it loads again |

"Not this time" to somebody who was never let in: as above, but K2 and K3 get no line.

## Every sentence a host reads about it

"True" means true for each kind K1 to K9. The old words are in the last list.

| # | Where | Sentence now | Before: not true for | Now |
| --- | --- | --- | --- | --- |
| 1 | Phone, before and after a call-off | "Guests with the app get a notice, unless they turned notices off. It goes to those who said Going or Maybe, and can come later or show only in Activity. Check with anyone who doesn't answer you." | K2, K3, K4, K5; late for K6 | True. K1 the first words; K2, K3 "unless"; K4, K5 "only in Activity"; K6 "later"; K8 is not on the list, and the host is asked to check |
| 2 | Phone, before and after a call-off, with web guests | "[Name] answered on the web and gets no notice. Tell this guest yourself." (more: "get", "Tell them yourself.") | before the call-off nobody was named | True for K7 |
| 3 | Phone, the guest list did not load | sentence 1, then "Anyone who answered on the web gets no notice. Tell them yourself." | as 1 | True |
| 4 | Phone, nobody said Going or Maybe | "Nobody on your guest list said Going or Maybe, so there is nobody for you to tell." | K8 | True: it speaks of the list only |
| 5 | Phone, before a call-off, and before taking somebody off the list | "The address goes from a guest's page when it loads again, and they may have seen it already." | K9, and a phone with no connection | True |
| 6 | Phone, before taking an app guest off the list | "Guests with the app get a notice, unless they turned notices off. It can come later or show only in Activity. Check with anyone who doesn't answer you." | K2 to K7 | True |
| 7 | Phone, before taking a web guest off the list | sentence 2 | K7 | True |
| 8 | Phone, under a web guest after a no; also when the answer was lost on the way | sentence 2 | K7 | True |
| 9 | Phone, spoken after a no | "You said not this time to [Name]. Guests with the app get a notice, unless they turned notices off." For a web guest: sentence 2 at the end | K2 to K7 | True |
| 10 | Phone, spoken after a yes | "[Name] is on the list." | nobody: it does not say they were told | Unchanged |
| 11 | Phone, a guest who can't come, taken off | sentence 5 only; "[Name] is off the list." | nobody: the server sends no notice | True |
| 12 | Phone, a guest who left, or across a block | "[Name] is no longer on the guest list." | nobody: it does not say why | Unchanged |
| 13 | Phone, under the address | "Shown only to guests you let in." Nothing once the party is off | K9, and after a call-off | True |
| 14 | Phone, making a party | "Only guests you let in see it." "They see the address once you accept them" | nobody: about the time before anybody is let in | Unchanged |
| 15 | Phone, Settings, Delete my account (with parties on) | "... it is called off when your account is deleted. Guests with the app get a notice, unless they turned notices off. Tell the others yourself before then." | K2 to K8 | True |
| 16 | Server, a plan route asked to end a party | "This is a party. Call it off on the party's own page. It says who gets a notice." | K2 to K8 | True |
| 17 | Server, a decision another phone made | "Not this time was already chosen on another phone." | K2 to K8 ("already told no") | True |
| 18 | Server, the other answers to a decision | "They were already let in from another phone." "They can't come any more, so there is nobody to let in." "This party was called off." | nobody: none says a guest was told | Unchanged |
| 19 | Phone, a party opened as a plan | "Everyone in it was told", "everyone is told it's back on" | all of them | **Open:** minor 8, goes with M3 |

No sentence says who turned notices off, or that somebody is across a block.

## What changed

- **Activity (task 2).** A call-off, and a no to somebody who had been let in, stay a line in Activity when the notice, or every notice, is off. Never on the lock screen. A block still hides it, also a later one. The no carries one new fact for this, `wasLetIn`.
- **Minor 3.** A new decision drops the guest's earlier "You're in" or "Not this time" for that party if it has not gone out, or is only a line in Activity. What was sent stays.
- **Minor 4.** The call-off question is gone as soon as the page reads that the party is off.
- **Minor 5.** The list is read again when the last decision is back, and only that decides whether a tap failed.
- **Minor 6.** The check is inside `removeMember`, after the sign-in and only for the host. Anybody else reads what they read for a plan that does not exist.
- **Minor 9.** Its row is in `docs/OPEN-ITEMS.md`, with 7 and 8, and two new ones (below).

Three changed files were not part of pxparty1, because the task needs them: `apps/api/src/modules/plans/routes.ts` (minor 6), `apps/mobile/src/features/settings/Data.tsx` with its test `deleteWords.test.tsx` (sentence 15), and `services/notify/src/service.ts` (task 2).

## Tests at the end

| What | Count lines |
| --- | --- |
| Whole phone app, alone on the machine | `Test Files 195 passed (195)` · `Tests 3122 passed \| 2 skipped (3124)` (the 2 skips are older) |
| API: parties, plans-cancel, plans-restore, plans-late-close, plans-closed-place, plans-handover, plans-alone, guests/called-off; fresh database | `Test Files 12 passed (12)` · `Tests 213 passed (213)` |
| services/notify, database tests; fresh database | `Test Files 11 passed (11)` · `Tests 163 passed (163)` |
| services/notify, the rest | `Test Files 19 passed (19)` · `Tests 324 passed (324)` |
| services/notify, SQL tests | `total 27 checks, 0 failed, 0 files with problems` |
| Types (contracts, API, notify, phone) | clean |
| Lint (contracts, API, notify whole; phone: the changed files) | clean |

The phone app ran whole twice. The first run went beside the API and notice tests and had one red: `Test Files 1 failed | 194 passed (195)` · `Tests 1 failed | 3121 passed | 2 skipped (3124)`. It was "Yours: the … menu edits, or deletes after asking" in `src/features/takes/__tests__/pb7takes.test.tsx`, which looked for a button before it was drawn. This work does not touch Takes. Alone, that file passed three times of three (`Tests 23 passed (23)`), and then the whole app passed. It is a test that depends on how busy the machine is.

**Red without the change.** With the old source put back: phone `20 failed | 20 passed (40)`, API `6 failed | 9 passed (15)`, notify database `6 failed | 25 passed (31)`. The rows of the table and the two guards that were already true stayed green there. Each was turned red by breaking its rule on purpose:

| Rule broken | Count line |
| --- | --- |
| A held-back notice leaves no line (K4, K5, K7) | `8 failed \| 23 passed (31)` |
| A notice fits across a block (K8) | `4 failed \| 27 passed (31)` |
| Quiet hours do not hold (K6) | `2 failed \| 29 passed (31)` |
| Never pushed (K1, K6) | `6 failed \| 25 passed (31)` |
| Every switched-off notice leaves a line | `1 failed \| 30 passed (31)` |
| A sent notice is dropped too | `1 failed \| 14 passed (15)` |

**Older tests changed, none weaker:** only words, in `guestList.test.tsx`, `let-in.test.ts`, `deleteWords.test.tsx`. Each still checks the whole sentence. The pretend server on the phone (`fakePartyApi.ts`) can now hold back one guest's decision.

## Done when

- Majors 1 and 2 closed: yes.
- Minors 3, 4, 5, 6 closed, 9 has its row: yes.
- The table and the counts are here: yes.
- Pushed, and no test runs any more: yes.

## Known limits

- A guest who was let in, then told no during quiet hours, and the party called off before the morning: neither notice nor line comes. An older test asks for that drop, so it stays. The host is asked to check. New row.
- The website keeps its old words about deleting an account. New row; the web is not this session's.
- A web guest who is let in is not named as getting no notice. No sentence says they were told, so nothing is untrue.
- Not tried: a real phone, a real push, a screen reader. The web app's tests and the rest of the API's did not run.
- `turbo` did not start on this machine, so builds, types and lint ran package by package. The database network was made by hand, as in pxparty1.
- `STATUS.md` is not updated: it is not one of this session's files.

## Changed words, for the owner

| Before | Now |
| --- | --- |
| "Guests with the app who said Going or Maybe get a notice, also those still waiting for you." | sentence 1; sentence 2 for web guests |
| "Everyone who said Going or Maybe gets a notice." and "The guests with the app get a notice." | sentence 1 |
| "Nobody has said Going or Maybe, so there is nobody to tell." and "Nobody had said ..." | sentence 4 |
| "The address goes from every guest's page." and "The address goes from their page, but they may have seen it already." | sentence 5 |
| "They're told you can't fit them in." | sentence 6; sentence 2 for a web guest |
| "[Name] is told not this time." | sentence 9 |
| "Only guests you let in see this." | "Shown only to guests you let in." |
| "... and those coming are told." (delete my account) | sentence 15 |
| "... so your guests are told." | sentence 16 |
| "They were already told no from another phone." | sentence 17 |

## What is left

Minor 7 is the owner's choice. Then the web part, and M3 (with minor 8) to M6. The switch stays off until then.

# pxparty1-fix2: a guest who still believes they are in hears of the call-off

Status: finished
Ran as: opus, effort medium (as the brief sets it). On the branch this session was assigned, from `2f34a690c`, joined with `origin/main` at `31dbdfcc9`. Parties stay switched off; the tests switch them on for themselves. No database step.

Major 1 and minors 1 and 2 of `.review/pxparty1-r2.md` are closed. **Parties must stay off:** the web part and M3 to M6 are still open.

## What changed

- **Major 1, the notice.** At a call-off the server also looks for guests who were let in, then told no, where that no reached them in no way. They get the call-off, by the same rules as everybody else: quiet hours, switches, limits, blocks. The late no is dropped, as before, so they get one word and not two.
- **"Reached them in no way"** means: the no still waits, is on its way, or was dropped because its moment passed. A no that was sent, or is a line in Activity, has reached them: no call-off. Only the newest no for this party counts.
- **Still not told:** a guest who was never let in, who can't come, or is across a block.
- **Major 1, the host's words.** "There is nobody for you to tell" stands only when nobody on the list said Going or Maybe, those told no included. When all of them were told no, the host reads the report's words (below).
- **Minor 1.** Sentences 9 and 15 now also say "It can come later or show only in Activity."
- **Minor 2.** The note above the Activity list names the two party notices that are kept though switched off.
- The row about the lost notice is gone from `docs/OPEN-ITEMS.md`.

## The new kind of guest (K10)

Let in and knows it, then told no, and the party called off before that no went out. Before this work: no notice and no line. Now, on the real tables (`services/notify/test/db/parties.test.ts`):

| K10, and also | Call-off notice | Line in Activity |
| --- | --- | --- |
| The app, notices on | yes | yes |
| This notice off, or all notices off | no | yes |
| No app, or no yes to notices | no | yes |
| Three plan notices that day | no | yes |
| Quiet hours | later, when they end | when the notice comes |
| Answered on the web | no | a line, but no app to see it in |
| Across a block | no | no |

## Every sentence held against K10

Numbers as in the table of `.handover/pxparty1-fix1.md`.

| # | Sentence | For K10 |
| --- | --- | --- |
| 1 | Before and after a call-off: "Guests with the app get a notice, unless ... Going or Maybe, and can come later or show only in Activity. Check with anyone who doesn't answer you." | True: K10 said Going or Maybe, and now gets it |
| 2 | "[Name] answered on the web and gets no notice. Tell this guest yourself." | True. It names web guests who were not told no. A web guest told no was named when the host said no (8) |
| 3 | The list did not load: 1, then "Anyone who answered on the web gets no notice. Tell them yourself." | True |
| 4 | "Nobody on your guest list said Going or Maybe, so there is nobody for you to tell." | **Was not true. Now not shown** when anybody said Going or Maybe |
| 4b | New: "The guests who said Going or Maybe were told no by you. A notice may not have reached them. Check with anyone you took off the list." | True |
| 5 | "The address goes from a guest's page when it loads again, and they may have seen it already." | True |
| 6 | Before taking an app guest off the list: "... It can come later or show only in Activity. Check with anyone who doesn't answer you." | True: at that moment nobody knows of a call-off |
| 7, 8 | A web guest taken off: sentence 2 | True |
| 9 | Spoken after a no: "... unless they turned notices off. It can come later or show only in Activity." | True |
| 10 to 14 | "[Name] is on the list.", "... is off the list.", "... is no longer on the guest list.", the words under the address | True: none says a guest was told |
| 15 | Delete my account: "... It can come later or show only in Activity. Tell the others yourself before then." | True: the account goes seven days after the ask, and a host can't decide on guests in between, so no "no" of theirs still waits by then. By reading |
| 16, 17, 18 | The server's answers | True: none says a guest was told |
| 19 | A party opened as a plan | Still open (minor 8, goes with M3) |

## Tests at the end

| What | Count lines |
| --- | --- |
| Whole phone app, once, alone on the machine | `Test Files 195 passed (195)` · `Tests 3126 passed \| 2 skipped (3128)` (the 2 skips are older) |
| API: parties (5 files), guests/called-off; fresh database | `Test Files 6 passed (6)` · `Tests 88 passed (88)` |
| API: plans-cancel, plans-restore, plans-late-close, plans-closed-place, plans-handover, plans-alone; a second fresh database | `Test Files 6 passed (6)` · `Tests 129 passed (129)` |
| services/notify, database tests; fresh database | `Test Files 11 passed (11)` · `Tests 173 passed (173)` |
| services/notify, the rest | `Test Files 19 passed (19)` · `Tests 325 passed (325)` |
| services/notify, SQL tests | `total 27 checks, 0 failed, 0 files with problems` |
| Types (contracts, API, notify, phone) | clean |
| Lint (notify whole; API: the parties files; phone: party, settings, `deleteWords`) | clean |

**Red without the change**, with the old source put back:

| Part | Count line |
| --- | --- |
| API (`let-in`) | `Tests 3 failed \| 16 passed (19)` |
| Notices, real tables (`db/parties`) | `Tests 9 failed \| 32 passed (41)` |
| Notices, rules (`party-notices`) | `Tests 1 failed \| 23 passed (24)` |
| Phone (`guestList`, `deleteWords`) | `Tests 5 failed \| 39 passed (44)` |

Three new tests check what must not happen, so they were green with the old source too. Each was turned red by breaking its rule on purpose:

| Rule broken | Count line |
| --- | --- |
| API: a guest who was never let in counts | `Tests 1 failed \| 3 passed \| 15 skipped (19)` |
| API: a guest who can't come counts | `Tests 1 failed \| 3 passed \| 15 skipped (19)` |
| API: a block is ignored | `Tests 1 failed \| 3 passed \| 15 skipped (19)` |
| API: a no that has reached them counts | `Tests 1 failed \| 3 passed \| 15 skipped (19)` |
| Notices: a block is ignored | `Tests 1 failed \| 8 passed \| 32 skipped (41)` |
| Phone: a list with only "can't come" reads as told no | `Tests 1 failed \| 14 passed \| 26 skipped (41)` |

**Older tests: none weaker.** The brief allowed a change to the older test that asks for the drop. It was not needed: the no itself is still dropped, and a refused guest still gets no call-off unless their no never went out. That test stands as it was. Two older tests changed, in words only, for minor 1: `deleteWords.test.tsx` (sentence 15) and one in `guestList.test.tsx` (sentence 9). Both still check the whole sentence. The table test in `db/parties.test.ts` has one more row of news and a longer title.

## Done when

- Major 1 closed, with tests: yes.
- Minor 1 closed, with tests: yes.
- Minor 2 closed: yes. It is a note in the code, so it has no test.
- The counts are here: yes.
- Pushed, and no test runs any more: yes.

## Known limits

- With other guests still on the list, sentence 4b is not shown. If all of those answered on the web, the host reads only their names, and nothing about somebody taken off earlier. Nothing in it is untrue.
- If the no is being sent at the very moment of the call-off, the guest can get both.
- A no that failed on every phone is a line in Activity, so it counts as having reached them.
- The website keeps its old words about deleting an account; its row stays open.
- Not tried: a real phone, a real push, a screen reader. The web app's tests and the rest of the API's did not run.
- `main` moved on by one commit (`d9959bbac`, the web app) while the tests ran. It is not joined in.
- The database network was made by hand, as in pxparty1. `STATUS.md` is not updated: it is not one of this session's files.

## Changed words, for the owner

| Before | Now |
| --- | --- |
| "Nobody on your guest list said Going or Maybe, so there is nobody for you to tell." when all who did were told no | "The guests who said Going or Maybe were told no by you. A notice may not have reached them. Check with anyone you took off the list." |
| Spoken after a no: "... unless they turned notices off." | the same, then "It can come later or show only in Activity." |
| Delete my account: "... unless they turned notices off. Tell the others yourself before then." | "... unless they turned notices off. It can come later or show only in Activity. Tell the others yourself before then." |

## What is left

Nothing of this task. Then, as before: minor 7 (the owner's choice), the web part, and M3 (with minor 8) to M6. The switch stays off until then.

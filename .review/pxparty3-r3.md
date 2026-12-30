# pxparty3, review round 3

Round: 3, a short check of the last repair
Reviewed commit: 2fa1ccec5, against 513256350 and main at c4c1100f9 (the branch holds all of main)
Blockers: 0
Majors: 0
Minors: 1 (came with this repair)
Tests: pass
Verdict: may it land: **yes**. Findings 1 to 4 of round 2 are closed. In 490 random orders nobody was let in past the places, and nobody heard or saw more than they may. Parties stay off.

The reviewer did not write this change. Report only: no code was changed. Made-up people only. "Tried" means: tried in a copy that was thrown away. This repository is public, so a privacy fault is named by page and severity only.

## Findings

### Minor

1. [minor, not on main, from this repair] `apps/api/src/modules/parties/jobs.ts:124` (`fewerNotTold`), used at `apps/api/src/modules/parties/routes.ts:405`. **A guest can hear "How many you can bring changed" when nothing changed for them.**
   - Trigger: a guest is in with 2 plus-ones. The host allows only 1. Before that notice goes out, the guest says they can't come, so it is dropped. The host allows 3 again. The guest answers "going" with 3 and is in. Then the host says no, and then yes. The guest hears "You're in" and also "How many you can bring changed". They still have all 3.
   - The same after a block that has ended, when the guest answers anew.
   - Why minor and not major: the sentence gives no number and says to open the page. The page is right. Nobody loses a place, and nobody is let in too many.
   - Smallest fix: a dropped notice counts only if the guest has not changed their answer since. The host's notice about that answer (`party_rsvp` or `party_join_request`, newer than the dropped one) shows it. One condition in `fewerNotTold`.
   - Tried: both forms are then quiet, and the other near forms still say what they must. `held-news` and `let-in` stay green (33 passed; the 300 random orders were left out of that run).

No major was found, on main or here, beyond those this repair closes.

## 1. Findings 1 to 4 of round 2

Each was tried by its own trigger (the branch's own tests, read and run) and by at least three forms near it (written for this check).

| Finding | Near forms tried | Now |
| --- | --- | --- |
| 1, major: a guest never hears of a no, a call-off or fewer plus-ones | News 5 minutes, 13 hours and 3 days old when it was held, also a yes and a new time. Away twice. A no and then a call-off, both unheard, for a kept account and for both staff routes. A no turned round three times while away. A block while away, ended or not. | Closed. Each hears what is so, once. After a block: nothing. |
| 2, major, privacy: the host's guest list | 32 pairs of guests who differ in that one thing only, plus reports of what a guest wrote. | Closed. See below. |
| 3, minor: let in again, not told of fewer plus-ones | Two cuts, down to none. Away through all of it. A guest who said maybe. | Closed. Finding 1 above is a small side effect. |
| 4, minor: "You're in" after the party | A yes, fewer plus-ones and a new time, held until after the end: by a kept account, by staff, by a won appeal. Also a party under way. | Closed. Nothing after the end. While the party runs, a yes still comes. |

With the server files of 513256350, 9 of these 14 near-form tests are red. On main 10 are red.

**The private question: no.** Neither the host nor a second host can tell by an answer, a code or the time of a block or a report. In 32 pairs every answer was the same: status, headers, words, the list, the counts and the host's page. The pairs took in people with the app and web guests, with and without shared plans, crews and follows, the block first and the report first. Reports of a review and of a comment also gave the same answers. Time: 300 rounds with three guests, two of them alike. The middle times lie within 0.2 ms of each other, and the two that are alike differ as much. With the old server files the same check is red.

## 2. Did the repair break or open anything

490 orders of 9 steps. 400 with everything, where about a third of the steps were two or three things at one moment through two copies of the API. 90 crowded ones, with 2 to 4 places and four things at one moment in every step.

- What took part: every answer; a yes and a no by the host and a second host; limits, plus-ones, approval; a new time; messages; blocks by the host, the guest and the second host, and their end; reports by hosts and guests; accounts that wait, are kept, are gone, are paused by staff and given back; quiet hours; notices going out; a call-off.
- **More let in than places: 0**, looked at after every one of the 4,410 steps.
- **What a guest last heard is what is so: 1,377 times compared, 0 wrong.** 378 notices were held on the way.
- **Nobody heard more:** no notice reached a guest who was away or across a block with the host, and none that did not fit the guest. This was asked after each step that ran alone and at the end of each order, when it is clear what was so. After steps at one moment it was not asked. 1,381 notices were heard in all.
- **Nobody saw more:** 9,800 looks by hosts and 19,582 by guests at the list, the numbers, the address, the names and the messages. All right.
- The host's pages were the same before and after a guest's account began to wait or was kept: 256 times out of 256.
- Server errors: 0. Blocks or reports refused for a guest who is there: 0.
- Four times a guest answered again after a cut, before its notice went out, and then heard of the change they already knew. True, only late. That code is older than this repair.
- The check works. With the old server files, 56 orders gave 13 wrong beliefs and 5 wrong plus-ones. With the party's lock taken out, 25 crowded orders let in too many 3 times. (The mixed orders alone did not notice the missing lock; that is why the crowded ones were added.)

## Tests: pass

The tests of this branch, on a database built from all migrations.

API, `test/parties/held-news.test.ts`, its own 300 random orders among them:

    Test Files  1 passed (1)
          Tests  15 passed (15)

API, `places-stay` and `off`:

    Test Files  2 passed (2)
          Tests  40 passed (40)

API, `parties`, `let-in` and `privacy` (57), and `f8-flow`:

    Tests  57 passed (57)
    Tests  2 passed (2)

API, `contract/pxblock-places`, `contract/privacy` and `test/privacy` (86), and `contract/plsblock`:

    Tests  86 passed (86)
    Tests  20 passed (20)

API, reports and staff (`takes/test/moderation`, `test/admin`):

    Test Files  5 passed (5)
          Tests  126 passed (126)

Notices, without a database:

    Test Files  19 passed (19)
          Tests  325 passed (325)

In the first run `held-news`, `f8-flow` and `plsblock` did not load, as this machine had only part of the packages. After the full install they ran and passed.

This check's own tests, not in the repository:

    Near forms:             Tests  15 passed (15)
    Privacy pairs and time: Tests  33 passed (33)
    Reports of writing:     Tests  2 passed (2)

Types of the API: passed. Lint of the five changed parts of the API: passed, run on the copy with the small fix in it.

## Not checked:

- No browser or phone was opened. The web and phone tests were not run: this repair changes none of their files.
- Notices to a real phone. The guests here had none, so what reached them is the line in Activity.
- The notice tests that need a database. No file of the notice service changed.
- Whether pages other than the party's, a block and a report tell anything about an account.
- Whether the owner allowed this repair (list 141). That list is not in this repository.

## Ready rows for docs/OPEN-ITEMS.md

| pxparty3-r3, 30 Dec 2026 | `.review/pxparty3-r3.md`, finding 1; apps/api/src/modules/parties/jobs.ts (`fewerNotTold`) | A guest let in again after a no can hear "How many you can bring changed" though nothing changed for them, when an older notice of that kind was dropped and they have answered anew since. The page is right. Count a dropped notice only if the guest has not changed their answer since (tried). | minor |

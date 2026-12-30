# pxparty3, review round 2

Round: 2 of 2, the last
Reviewed commit: 513256350, against 9bb9297c1, 55539472e and main at b8ba3f4b8
Blockers: 0
Majors: 2 (both narrow; main has both too; this change makes neither worse)
Minors: 3 (two are on main too; one came with this change)
Tests: pass
Verdict: may it land: **yes**. Both findings of round 1 are closed. In 430 random orders nobody was let in past the places. The two majors are older, and parties are off, so nobody meets them. **Both must be fixed before parties are switched on.**

The reviewer did not write this change. Report only: no code was changed. Made-up people only. "Tried" means: tried in a copy that was thrown away. This repository is public, so a privacy fault is named here by page and severity only. The detail is in the closing message of this session.

## Findings

### Major

1. [major, main too, not from this change; this change closes most of it] `apps/api/src/modules/parties/jobs.ts:108` (`sendHeldPartyNews`). **A guest who was told they are in may never hear that this has changed.**
   - Trigger, in general words: the host's news (a no, a call-off, fewer plus-ones) was made before the guest's account began to wait, and had not gone out yet. It is dropped, and it does not go out when the account is kept. News made after that moment does go out: this change does that rightly.
   - The guest's page is right as soon as they open it. Until then they still believe the older "you're in".
   - An account that staff paused and gave back has the same gap (seen for a no).
   - By the brief's own rule this is a major. It is narrow.
   - Smallest fix: compare the time the news was held (`updated_at`), not the time it was made (`created_at`). One word.
   - Tried: the no, the call-off and the fewer plus-ones then all reach the guest, and the 93 party and block tests that were run stay green. Not tried: the same for an account given back by staff (`apps/api/src/modules/takes/moderation.ts:151`, and the staff action in the database).

2. [major, privacy, main too] **The guest list, as the host has it.** The detail and the fix are in the closing message of this session. Tried: the main part of the fix works, and the party and block tests stay green.

### Minor

3. [minor, main too] `apps/api/src/modules/parties/routes.ts:264` (the plus-ones that are cut) and `decidePartyGuest`. **A guest who is let in again after a no is not told that they can bring fewer.**
   - Trigger: told in with a plus-one, then a no, then the host allows fewer plus-ones, then a yes. The guest hears "You're in". Nothing says that the plus-one is gone. Their page shows it.
   - Found twice by the random orders, then seen again alone.
   - Smallest fix: leave refused answers as they are when plus-ones are cut. Cut them at the yes, and send the notice that exists. About five lines. Tried: the guest hears both; the tests stay green.

4. [minor, from this change] `apps/api/src/modules/parties/jobs.ts:107`. **Somebody who keeps their account after the party can hear "You're in. Open it to see where and when."**
   - The held news gets a new date, so the rule that drops old news no longer sees that it is old. The party is over by then.
   - Smallest fix: let only a no or a call-off through when the party has ended. One condition. Tried: it works; the tests stay green.

5. [minor, privacy, main too] **The guest's party page.** The detail is in the closing message of this session. Owner's choice.

## 1. The findings of round 1, by their own triggers

| Finding | Now |
| --- | --- |
| 1, more let in than places | Closed. A party for 2: two others, asking at the same moment, both hear "This party is full." The first guest keeps the account. 2 people are in. |
| 2, waiting though approval is off | Closed. With no room: "This party is full." With room: let in, and the next new guest hears that it is full. |

## 2. Random orders

430 orders of 10 steps: 340 with everything, and 90 with small limits and many answers. In about half of the steps, two to four things happened at the same moment, through two copies of the API (2,096 times).

- What took part: every answer; a yes and a no by the host and by a second host; the limit up, down and away; plus-ones; approval; the link; blocks by the host, the guest and the second host, and their end; an account that waits, is kept, or is gone (guest and host); an account paused by staff and given back; a message; notices going out; a call-off.
- **More let in than places: 0.** The database itself looked at every saved change, so a moment in between would show too.
- After each step (4,666 looks): the count, the host's page, the host's list with its numbers, each guest's own page, and who sees the address. All said the same, each time.
- Words: 634 times, what a guest last heard was compared with what is so. Not so: 2, both finding 3. Finding 1 needs its own order of things and was tried alone.
- Refusals with a number or "full", one step at a time: 40, all right.
- Server errors: 0. (Three came from the check itself, which set the same date twice.)
- The check works. With the server files of 9bb9297c1 it found too many people, and numbers that differ. With the party's lock taken out it also found too many people. 25 orders each.

## 3. What a number or a sentence tells about another guest

- Finding 2 is the one thing found.
- The numbers do not move while an account waits: count, list, names, "waiting" and places left stay as they were.
- When an account is gone, or there is a block, the row goes and the count drops. The two look the same.
- A second host or a guest who shares a block with somebody on the list sees a count higher than the names. This is known and on main too.

## 4. What worked before

- Nothing found that broke. The branch holds all of main, so it lands without a conflict.
- Blocks and "keep my account" work with parties off too. Their tests are green.
- New: an account whose day has come can not be kept any more. Sign-in already said so.
- Landing brings the 6 commits between main and 513256350, those of the earlier party work among them.

## 5. Parties stay off

The change touches no switch, setting, database step or deploy file. The "off" tests of the API, web, phone and shared package are green. The new sentence on the delete pages shows only with parties on.

## 6. The new tests

- With the old server files 12 of the 20 new tests are red. The other 8 guard what was right already. The hand-over says how each of those is red without its guard; that was not run again here.
- With the old pages, 5 web tests and 1 phone test are red.
- Older tests: none weaker. Three check a longer sentence. Two web tests check the new sentence, and that the old one is not there.

## Tests: pass

API, `test/parties` (the branch's own files), database from all 171 migrations:

    Test Files  6 passed (6)
          Tests  99 passed (99)

API, privacy and blocks (`test/privacy`, `contract/privacy`, `contract/plsblock`, `contract/pxblock-places`):

    Test Files  4 passed (4)
          Tests  106 passed (106)

Web, party pages, delete page and privacy pages:

    Test Files  17 passed (17)
          Tests  200 passed (200)

Web, tests about terms, the link terms among them:

    Test Files  13 passed (13)
          Tests  161 passed (161)

Phone, `src/features/party` and `deleteWords`:

    Test Files  7 passed (7)
          Tests  94 passed (94)

Shared package:

    Test Files  30 passed (30)
          Tests  379 passed (379)

Notices, without a database:

    Test Files  19 passed (19)
          Tests  325 passed (325)

Website, `tests/app-privacy.test.ts`: `tests 30`, `pass 30`, `fail 0`.

Red without their change:

    API, old server files:   Tests  12 failed | 8 passed (20)
    Web, old pages:          Tests  5 failed | 160 passed (165)
    Phone, old page:         Tests  1 failed | 2 passed (3)

With the small fixes of findings 1 to 4 in a copy (`places-stay`, `let-in`, `parties`, `plsblock`):

    Test Files  4 passed (4)
          Tests  93 passed (93)

Types of the API, web and phone: passed. Lint of the changed parts of the three: passed.

## Not checked:

- No browser, phone or old build was opened.
- The notice tests that need a database, and the database's own tests: the change does not touch those files.
- Types and lint of the website.
- Main was read for each finding, not run.
- The 8 new tests that were green before: their guards were not taken out one by one again.

## Ready rows for docs/OPEN-ITEMS.md

| pxparty3-r2, 30 Dec 2026 (main too) | `.review/pxparty3-r2.md`, finding 1; apps/api/src/modules/parties/jobs.ts (`sendHeldPartyNews`); apps/api/src/modules/takes/moderation.ts | A guest who was told they are in may never hear of a no, a call-off or fewer plus-ones, if that news was still waiting when their account began to wait, or while staff had paused it. Compare `updated_at`, not `created_at`, and do the same when staff give an account back. **Must be fixed before parties are switched on.** | major |
| pxparty3-r2, 30 Dec 2026 (main too) | `.review/pxparty3-r2.md`, finding 2; the party's guest list, as the host has it | Privacy. The detail is in the closing message of the review. **Must be fixed before parties are switched on.** | major |
| pxparty3-r2, 30 Dec 2026 (main too) | `.review/pxparty3-r2.md`, finding 3; apps/api/src/modules/parties/routes.ts (`updateParty`, `decidePartyGuest`) | A guest let in again after a no is not told that they can bring fewer than before. Cut the plus-ones at the yes, and send the notice that exists. | minor |
| pxparty3-r2, 30 Dec 2026 | `.review/pxparty3-r2.md`, finding 4; apps/api/src/modules/parties/jobs.ts (`sendHeldPartyNews`) | Somebody who keeps their account after the party can still hear "You're in". When the party has ended, let only a no or a call-off through. | minor |
| pxparty3-r2, 30 Dec 2026 (main too) | `.review/pxparty3-r2.md`, finding 5; the guest's party page | Privacy. The detail is in the closing message of the review. | minor; owner's choice |

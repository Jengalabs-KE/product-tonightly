# pxvia1: an event says where it comes from. Short check of the extra repair

Reviewed commit: 3780fec87, against 8c6967372 and against main at 31dbdfcc9, which is merged into it. Main has since moved on by one commit (d9959bbac, the web app); the two merge with no conflict. That merge was made here only, not pushed.
Reviewer: a fresh session that did not write the code. Made-up data only.

Blockers: 0
Majors: 0
Minors: 3 (1 minor, 2 low)

**Yes, it may land.** Findings 1 to 6 are closed. In the 43 orders and 18 more tries of my own, no partner's name stood on a link that is not theirs. No older test is weaker, and the whole API suite is green.

## Findings

### 1. [minor] The new orders test needs a tool that the full check's API job does not install

- **Where:** `.github/workflows/check.yml:210` (the job "api") and `apps/api/test/contract/event-source-orders.test.ts`. From this work; not on main.
- **Trigger:** the next full check that the founder asks for. The test starts the reader with `uv`. The "discovery" job installs `uv`; the "api" job does not. The test file then fails and says so. The check is switched off today, so nothing is red now.
- **Smallest fix:** one step in the "api" job, `pip install uv==0.9.5`, as the "discovery" job has it. No trigger changes. Not tried: no workflow was run.

### 2. [low] A partner that changes its link after staff published its event has a name and no link, for good

- **Where:** `services/discovery/src/discovery/writer.py` (`_update`), read by `apps/api/src/modules/places/event-source.ts:78`. The event keeping the old ticket link is on main too; the name without a link is from this work.
- **Trigger, tried:** staff publish a partner's event, the reader ties it, then the partner sends a new link. The reader does not touch a link on an event that staff published, so the event keeps the partner's old link. The two differ, so the name stands alone.
- **This is the safe side:** no wrong link is shown. At 8c6967372 the old link was still given.
- **Smallest fix:** add it to the open row "pxvia1 round 1, #6", which is about the same gap. Not tried.

### 3. [low] A guest test can go red by chance (main too)

- **Where:** `apps/api/test/guests/guest-pitch-ask.test.ts:332-333`. This change does not touch it.
- **Trigger:** the test looks for "123" anywhere in the answer, and a random made-up id can hold it. The repair's hand-over saw it once. It was green in this check's whole run.
- **Smallest fix:** look for the planted words, and take the ids out before looking for the number. Not tried.

## 1. Findings 1 to 6 of round 2, by their own triggers

| Finding | Now | How it was tried |
| --- | --- | --- |
| 1. A partner's name on another's link | Closed | All three orders of the finding, real reader, writer and staff steps: 19 to 22, 17 and 18, 28 and 29 |
| 2. "The same site" on a shared platform | Closed | Order 14. No site is judged any more |
| 3. The source link and the rule for testers | Closed | The tester setting on, a real partner event read through the public page: the name, no source link, no ticket link. A made-up place with a made-up link keeps it (unit test) |
| 4. Three more inside-network endings | Closed | Two of them sent by a partner's feed (`.home`, `.intranet`), all three in the contracts test. Ordinary names such as `home.example.com` still pass |
| 5. The row in docs/OPEN-ITEMS.md | Closed | The new words are right. See finding 2 for one more case |
| 6. A branch name in the history | Closed in the file | The old merge commit 407fb3454 still has it. Land as one commit with its own message |

**The package `tldts` is gone** from `apps/api/package.json`, and no source file uses it. `package.json`, `apps/api/package.json` and `pnpm-lock.yaml` are the same as on main, byte for byte. The lock file still names it, on main too, because another package brings it in.

**The 43 orders:** all 43 right, with the real reader and writer.

**18 tries of my own**, with the same reader, writer and staff steps. P and Q are partners, A and B are ticket sites.

| # | Order | Shown | Right? |
| --- | --- | --- | --- |
| 1 | Staff change the link; P's find changes to another link, then to staff's link, then to none | No link; P with that link, which is now its own; no link | Yes |
| 2 | A and P together; P's find then loses its link | P, no link | Yes |
| 3 | P published by staff and tied; P's find then changes | P, no link | Yes, but see finding 2 |
| 4 | A and P; P paused | No source at all | Yes |
| 5 | The same; P's find changes while it is paused; P is turned on again | P with its own link, then no link after the next round | Yes |
| 6 | A and P; P deleted; Q without a link joins, then A sends again | Q, no link | Yes |
| 7 | P deleted, and it sends again | No source | Yes |
| 8 | The same, with its stop taken off by hand | No source: the reader still leaves it out | Yes |
| 9 | P deleted and back as a new source with a new link, then with its old link | Its own link each time | Yes |
| 10 | P's event merged into A's, that into B's, then a round | P, no link | Yes |
| 11 | Both merges undone, one after the other | Each event has its own link again; only P's own has P's link | Yes |
| 12 | A's and B's events merged into P's, a round, then staff change the link | P with its own link; then no link | Yes |
| 13 | P's event merged into Q's, that into A's, then Q deleted, then a round | P, no link, at every step | Yes |
| 14 | P's event merged into Q's, then Q deleted: Q's link stays on the event | P, no link | Yes |
| 15 | P and Q send the very same link; Q paused, then deleted | No link while both are there or Q is paused; P with the link after | Yes |
| 16 | P moves its event to another date, away from A's or alone | P with its own link | Yes |
| 17 | P sends http, an inside-network name, a login in the link, a data file or its own feed's address | P, no link | Yes |
| 18 | A and P without a link; A deleted; P then sends a link | P, no link; then P with its own link | Yes |

At 8c6967372, tries 1, 3, 14 and 17 of these are red, so they do test the change.

## 2. Did the last change break anything?

- **No.** The whole API suite, once, in four parts, each with a fresh database: all green.
- **The new tests are red without their change:** 21 of 150 with the old rule and the old guard (19 and 2), and 1 of 12 in contracts. The same as the hand-over says.
- **Older tests:** none is weaker. Two asked for rules that are gone ("alone", "the same site"), and their places are taken by stricter ones. The rest only got the partner's find beside its sighting.
- **The tester guard:** no other answer in the contracts holds one `source` as an object, so nothing else loses a link.
- **Speed:** the new look-up uses indexes that are there already. With 100,000 more finds it took 0.2 ms.

Tests: pass

All on 3780fec87, local database, unless it says otherwise.

- The orders file alone: `Test Files  1 passed (1)`, `Tests  47 passed (47)` (the 43 and four more)
- API part 1 of 4: `Test Files  46 passed (46)`, `Tests  663 passed (663)`
- API part 2 of 4: `Test Files  46 passed (46)`, `Tests  626 passed | 5 expected fail (631)`
- API part 3 of 4: `Test Files  46 passed (46)`, `Tests  773 passed | 4 expected fail (777)`
- API part 4 of 4: `Test Files  45 passed (45)`, `Tests  629 passed (629)`
- My own tries (16 tests for the table above and one for the tester setting; not pushed): `Test Files  1 passed (1)`, `Tests  17 passed (17)`. Against the old source: `Tests  5 failed | 12 passed (17)`
- Without the change, the four API test files: `Test Files  4 failed (4)`, `Tests  21 failed | 129 passed (150)`. Contracts: `Tests  1 failed | 11 passed (12)`
- Contracts, whole: `Test Files  30 passed (30)`, `Tests  379 passed (379)`. The same on the trial merge with the newest main.
- On the trial merge: website events pages `Test Files  4 passed (4)`, `Tests  25 passed (25)`; phone event tests `Test Files  1 passed (1)`, `Tests  6 passed (6)`
- Types: clean for API and contracts. Lint: clean for contracts, and for the API's places folder, the guard and the changed tests.

Two early starts of the API parts are not counted. Both were my own set-up: the packages were not built yet, and two runs shared one database. The counts above are from clean runs.

Not checked:

- A real phone, a browser, page sizes. No screen changed in this repair.
- The API suite on the trial merge with d9959bbac. That commit changes the web app only.
- The whole website and phone suites, and the reader's own tests. The reader is not changed.
- Real partner feeds. None is on.
- A demo place read through the public page with the tester setting on. The test database has none; the unit test covers it.

Verdict: may it land: yes. Land it as one commit with its own message. Finding 1 can go with the landing or as a row.

## Ready rows for docs/OPEN-ITEMS.md

| Source | File | Finding | Severity |
| --- | --- | --- | --- |
| pxvia1 round 3, #1 | `.review/pxvia1-r3.md`; .github/workflows/check.yml (job "api") | Before the next full check: `event-source-orders.test.ts` starts the reader with `uv`, and the "api" job does not install it. Fix, not tried: the step `pip install uv==0.9.5`, as in the "discovery" job. No trigger changes. | minor |
| pxvia1 round 3, #2 | `.review/pxvia1-r3.md`; services/discovery/src/discovery/writer.py (`_update`) | A partner that changes its link after staff published its event: the event keeps the old ticket link, and the partner's name has no link. Settle it with "pxvia1 round 1, #6". | low |
| pxvia1 round 3, #3 | `.review/pxvia1-r3.md`; apps/api/test/guests/guest-pitch-ask.test.ts:332 | The test looks for "123" and goes red by chance when a random id holds it. Fix, not tried: look for the planted words, and take the ids out before looking for the number. | low |

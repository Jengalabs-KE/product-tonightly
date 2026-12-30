# pxvia1: an event says where it comes from. Check, round 2 (the last)

Reviewed commit: 8c6967372, against main at 467162255 and against round 1's ac3ea67fe. Main has since moved on by one commit (e3e7d0d6f, the website); the work merges with it with no conflict. That merge was made here only, not pushed, and no test ran on it.
Reviewer: a fresh session that did not write the code. Made-up data only.

Blockers: 0
Majors: 3
Minors: 3 (all low)

**Not yet.** Findings 2, 4 and 5 of round 1 are closed. Finding 1 is closed for the case it was found by, and still open in other orders: a partner's name can still stand on another's link. One new major: the link is not covered by the rule that keeps testers away from real venues, and an older test on main goes red because of it. The fixes are small and were tried.

## Findings

### 1. [major] A partner's name can still stand on somebody else's link

- **Where:** `apps/api/src/modules/places/event-source.ts:85-86` ("alone"). In this work; not on main.
- **What happens:** when the partner is the only source on record, the event's link is taken to be the partner's. The record does not show that. Tried with the real reader, the real writer and the real staff steps on a local database:

| Order | What the page says | How long |
| --- | --- | --- |
| A partner (its event has no link) and a ticket site send one event. It waits for staff, and staff publish it | The partner's name with the ticket site's link | Until the reader's next round, normally 15 minutes |
| A ticket site's event is published by staff, or is there already. A partner joins. The ticket site then says no and its records are deleted | The partner's name with the link of the site that said no | For good |
| A partner's event, alone. Staff change its link, before or after it is published | The partner's name with the link staff chose | For good |

- **The first row is the usual road for a new partner:** the first 20 finds of any new source go to staff. Staff publishing writes one source record for all the senders, and it lists them in `sources`. The code reads that list for other credits, not for a partner's.
- **The third row** is in the hand-over as a known limit, and part of the second. They are counted here because a name on another's link is a major in this check.
- **Smallest fix (tried):** ask the reader's own store. It already keeps each source's find with the link that source sent (`discovery_item_sources.facts`). Give the partner's link only when the event's link is the one kept with that partner's own find for this event. About eight lines, no database step; the API may already read that table. It takes the place of both "alone" and "same site".
- **With it:** 0 wrong in all 43 tries below, where the reviewed commit has 6. No right link was lost, and some came back: a partner whose tickets are on another site keeps its link when a second source joins. The speed is the same.
- **Cost:** 8 of the 27 tests of the rule put a partner's find in by hand, or ask for the "same site" rule. They need the stored find too, or a new expectation. The package `tldts` can go again.

### 2. [major] "The same site" is not always the partner's site

- **Where:** `apps/api/src/modules/places/event-source.ts:50-56` (`sameSite`) and `:86`. In this work; not on main.
- **What happens:** two addresses count as one site when they share the whole domain. Many businesses share one domain on site builders, ticket platforms and calendar services. The list the package uses knows some of these and not others. Of 13 well-known shared hosts tried, 8 count as one site for everybody on them.
- **Tried with the real reader and writer:** a partner's feed that sits on a ticket platform, and a listing with a link that the platform's own source gave. The partner's name stood on that link.
- **Domains that only look alike are refused:** see section 1.
- **Smallest fix (tried):** the same as finding 1.

### 3. [major] The source link is not covered by the rule for testers, and a test on main goes red

- **Where:** `apps/api/src/lib/venue-guard.ts:123` and `:210`, and the new field at `packages/contracts/src/places.ts:167`. Since round 1's commit; missed in round 1. Not on main.
- **What happens:** while the tester setting is on, no answer may carry a link to a real venue. The event's ticket link is taken out. The source link is the same address, and it stays. Tried on the real answer: the ticket link is empty and the source link is there.
- **The test that says so:** `apps/api/test/venue-guard.test.ts`, "every contact-like field of every route is guarded or explained": `getEvent: source.url`. It passes on main and fails on ac3ea67fe and on 8c6967372. The hand-over's 45 test files did not include it.
- **Smallest fix (tried):** add "source" to `SOURCE_LISTS`, **and** a branch for a single source: keep the name, and keep the link only when the venue is made-up and so is the link. Adding the word alone turns the test green and leaves the link in, because that branch reads lists only. Add a test for the single source.

### 4. [low] A few more names that only work inside a network pass as links

- **Where:** `packages/contracts/src/listings.ts:93`. Main too.
- **What happens:** the endings from round 1 are now refused, in every spelling tried. `.intranet`, `.home` and `.private` still pass. A source would have to send one.
- **Fix:** add them. Not tried.

### 5. [low] Two rows in docs/OPEN-ITEMS.md need new words after the fix

- **Where:** the row "pxvia1 round 1, #6". It says that the reader does not keep a partner's own link. It does, in its own store, only not with the sighting. With the fix for finding 1 the row gets smaller: what is left is a partner's event whose listing has somebody else's link.
- **Fix:** reword it with the repair. The other row (#3, taps are not counted) is right as it is.

### 6. [low] Branch names in the history

- **Where:** the message of the merge commit 407fb3454, and `.handover/pxvia1.md:4`.
- **What happens:** both hold a branch name that breaks repository rule 8. The hand-over names the first one only.
- **Fix:** land as one commit with its own message, and take the name out of that line. Not tried.

## 1. Round 1's findings, by their triggers

| Round 1 | Now |
| --- | --- |
| 1. A partner joins an older listing | Closed for that trigger: name, no link. Other orders are open: findings 1 and 2 above |
| 2. The list is slow with many opt-outs | Closed |
| 4. Inside-network names | Closed for the four endings named, in capitals, with a last dot, with a port, and for the ending alone. See finding 4 |
| 5. A credit that is not text | Closed: a list, an object, a number and true are no credit, on both kinds of record |
| 3 and 6 | Rows in docs/OPEN-ITEMS.md, as asked |

**Every order, with the real reader and writer (43 tries).** P is a partner, Q a second partner, A a ticket site.

| Order | Shown | Right? |
| --- | --- | --- |
| P alone; P alone with tickets elsewhere; P changes its link | P with its own link | Yes |
| A then P; P then A; both in one night (P sends a link on its own site) | P with its own link: the reader puts the partner's link on the event | Yes |
| P (tickets elsewhere) then A | P, no link | Yes, but the link is P's own |
| A then P, P then A, both in one night (P sends no link) | P, no link | Yes |
| A's listing from outside the reader's store, then P | P, no link | Yes |
| A then P, then A paused or deleted (P's link is on the event) | P with its own link | Yes |
| A's listing from outside, or A published by staff; then P; then A deleted | P with A's link | **No: finding 1** |
| A and P (no link) wait together, staff publish | P with A's link until the next round, then no link | **No: finding 1** |
| The same, A paused before staff publish | No link after the next round | Yes |
| A published by staff, then P | P, no link | Yes |
| P waits, staff merge it into A's listing | P, no link | Yes |
| Two listings merged by staff, both ways round | P, no link | Yes |
| Staff change the link on an event of A and P, or add one where P sent none | P, no link | Yes |
| Staff change the link on P's own event, while it waits or later | P with the link staff chose | **No: finding 1** |
| P and Q, any order | One name, no link; or Q with Q's link when P sent none | Yes |
| The venue first or second, with P, and with A after | P, no link | Yes |
| A person's entry or staff first, then P, and A after | P, no link | Yes |
| P first, then a person's entry or staff | P with its own link | Yes |
| P's feed sits on A's platform, A's link on the event | P with A's link | **No: finding 2** |

**Domains that only look alike.** Refused, each tried against the rule: a name with the partner's name inside it, the partner's domain as the first part of another, a hyphen for a dot, a shorter ending, look-alike letters from another alphabet in both spellings, and the partner's domain put behind `@`, `#`, `?`, a back slash, a tab or a line break. Two names under `.co.ke` or `.or.ke` are two sites. Number addresses and a feed given as a file match nothing.

**Unsafe links.** None got through the rule itself: http, a login in the link, a data file and the feed's address are all refused. Finding 3 is about where the link may be shown.

## 2. Speed

Middle of nine runs on a local database. The list has 100 partner events.

| Opt-outs | One event: main | One event: now | List: main | List: now | List: round 1 (one run) |
| --- | --- | --- | --- | --- | --- |
| 0 | 10 ms | 14 ms | 11 ms | 11 ms | 23 ms |
| 200 | 13 ms | 16 ms | 13 ms | 11 ms | 1.3 s |
| 1,000 | 11 ms | 33 ms | 11 ms | 12 ms | 6.1 s |

The list no longer asks for the source, so opt-outs do not touch it. If a card ever shows the source, 100 events with 1,000 opt-outs would take about 0.5 seconds.

## 3. Older and newer

Three servers (main, round 1, now) read with the contracts of three apps: all nine pairs read the event and the list.

| | Result |
| --- | --- |
| Older app (main), new server | Reads both, drops the source |
| Round 1's app, new server | Reads both; the source on the event, none in the list |
| New app, older server | Reads both; no source, and the page keeps its old words |

## 4. Page sizes

Both builds were measured here. 67 pages each, none over 300 KB. The limit and the check are not touched.

| Page | Main | Now |
| --- | --- | --- |
| Event | 261.0 KB | 261.0 KB (no source; round 1's hand-over measured 0.3 KB more with a long name) |
| Events list | 215.7 KB | 215.7 KB |
| Biggest, a plan | 299.7 KB | 299.7 KB |

Six other pages moved by 0.3 KB or less, some up and some down. This work does not touch them.

## 5. Tests

- The new tests against round 1's source: API 13 of 27 red, contracts 1 red. They are the new ones. As the hand-over says.
- One older test changed: it asked for the source in the list, which now has none on purpose. A new test holds that. No other older test changed, and none is weaker.
- Missing: the orders in finding 1, the shared platform in finding 2, and the single source in finding 3.

Tests: fail

One test fails, and it is this work's: finding 3. All on the reviewed commit, local database.

- API, the 39 files that touch events, tickets and sources, in three parts:
  - `Test Files  1 failed | 12 passed (13)`, `Tests  1 failed | 323 passed (324)`. The one: `test/venue-guard.test.ts`. The same file on main: `Tests  74 passed (74)`; on ac3ea67fe: `Tests  1 failed | 73 passed (74)`.
  - `Test Files  13 passed (13)`, `Tests  189 passed (189)`
  - `Test Files  13 passed (13)`, `Tests  156 passed (156)`
- API, the other 142 files, because the hand-over's list had missed one: 113 passed at once. 29 failed at first through my own set-up: three runs side by side shared one counter for made-up phone numbers, so sign-in said "Too many tries". Run again, each part with its own counter and a fresh database, all 29 pass: `Test Files  9 passed (9)`, `Tests  120 passed (120)`; `Test Files  10 passed (10)`, `Tests  172 passed (172)`; `Test Files  10 passed (10)`, `Tests  220 passed | 2 expected fail (222)`.
- The two test files of the rule alone (they are in the 39 too): `Test Files  2 passed (2)`, `Tests  27 passed (27)`. Against round 1's source: `Tests  13 failed | 14 passed (27)`
- Contracts, whole: `Test Files  30 passed (30)`, `Tests  379 passed (379)`
- Website events pages, their own settings: `Test Files  4 passed (4)`, `Tests  25 passed (25)`
- Phone, event tests: `Test Files  1 passed (1)`, `Tests  6 passed (6)`
- Page sizes: 67 pages on main and 67 now, `Budget kept.` on both.
- Types: clean for contracts and API. Lint: clean for the API's places folder and its two test files.
- With the trial fix for finding 3, `venue-guard.test.ts` and `pt4-venue-guard.test.ts`: `Tests  86 passed (86)`. That run had the word in the list only; the branch for a single source was added after it and tried by hand on four cases.

Not checked:

- A real phone, a real screen reader and a look in a browser. No screen changed since round 1.
- The whole website and phone test suites. The hand-over's counts were not repeated; only the event tests ran here.
- The reader's own tests. This work does not change the reader; it was run for the 43 tries.
- Real partner feeds. None is on, so nobody sees findings 1 and 2 today.
- The three fixes together on the whole API suite. They were tried in a scratch copy, which is not pushed.

Verdict: may it land: no. Fix findings 1, 2 and 3 first. One small repair closes all three. This was the last round, so the founder or the orchestrator decides how the repair is checked. The 43 orders above and the red test are enough to check it by.

## Ready rows for docs/OPEN-ITEMS.md

Findings 1, 2 and 3 are to be fixed before landing. If the work is landed first all the same, use these rows.

| Source | File | Finding | Severity |
| --- | --- | --- | --- |
| pxvia1 round 2, #1 | `.review/pxvia1-r2.md`; apps/api/src/modules/places/event-source.ts:85 | Before the first partner feed is on: a partner's name can stand on another's link when the partner is the only source on record (staff published a find of two sources, the other source was deleted, or staff changed the link). Fix, tried: give the link only when it is the one the reader keeps with that partner's own find (`discovery_item_sources.facts`). | major |
| pxvia1 round 2, #2 | `.review/pxvia1-r2.md`; apps/api/src/modules/places/event-source.ts:50 | Before the first partner feed is on: "the same site" takes everybody on a shared platform for one site. Fix, tried: the same as #1. | major |
| pxvia1 round 2, #3 | `.review/pxvia1-r2.md`; apps/api/src/lib/venue-guard.ts:210 | The source link is not taken out for real venues while testers are on, and `venue-guard.test.ts` is red. Fix, tried: guard a single `source` as the lists are guarded. The word in `SOURCE_LISTS` alone is not enough. | major |
| pxvia1 round 2, #4 | `.review/pxvia1-r2.md`; packages/contracts/src/listings.ts:93 | The link rule lets through names ending in .intranet, .home and .private. Ticket links too. Fix: add the endings. | low |

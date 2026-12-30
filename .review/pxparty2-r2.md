# pxparty2, review round 2

Round: 2 of 2
Reviewed commit: 757c25bb046ec6e2c16ed77d447c1dc9308cbc93 (the difference from 27615bc71, joined with main at 759958350; it also merges with main at 1428aeb38 without a conflict, and that step changed nothing in the web app)
Blockers: 0
Majors: 1 from this repair, and 1 older one that is on main too and does not count against landing
Minors: 5
Tests: pass
Verdict: may it land: **no, not as it stands**. One sentence to the host is not true in one kind of state, and this repair brought it in. The fix is one line plus two rules of the table. It was tried and is green, so no third round is needed for it. The address itself was safe in every case tried.

The reviewer did not write this change. Report only: no code was changed. Made-up people and addresses only. Parties stay switched off.

Files are under `apps/web/app/(guest)/party/`, unless a full path is given. "Tried" means: tried in a copy that was thrown away.

## Findings

### Majors

1. [major, new with this repair] `_components/GuestParty.tsx:115`; the table allows it at `_tests/guest-truth.test.tsx:251-252`. **The host reads "The address is only for guests you let in." while new guests get it without being let in.**
   - When: the host has switched approval off, and somebody from before still waits for room. The host's page then uses the "lets in" sentence, because one person waits. But the server lets a new guest in by itself when approval is off (`apps/api/src/modules/parties/routes.ts:319`), and they get the address.
   - So the host is told that fewer people see their home address than really do. It is the same kind of fault as finding 2 of round 1. Just below, the page says that guests answer from the link they share.
   - Seen in the browser, with Going and with Maybe. The table gives this page too, and calls it true: its rule was written like the page and not like the server.
   - For a guest who waits the same sentence is right, and should stay.
   - How far it reaches today: parties are off, and no screen of ours switches approval off yet. The server can do it.
   - Main too: no. At 27615bc71 no either: that sentence did not look at who waits.
   - Smallest fix: take `|| !!view?.host?.counts.waiting` out of `letsIn`. The host then reads "...who answer Going or Maybe." In the table: line 251 needs `asks(f.s)` alone, and line 252 also holds for the host when somebody waits.
   - Tried: with the two rules put right and the page as it is, the table is red for both kinds of host, in 84 states. With the line changed too: `Tests  96 passed (96)`, both party files.

2. [major, older, main too, not from this commit] `apps/api/src/modules/parties/routes.ts:321`. **A party with room for one is called full to somebody who asks to bring one more.**
   - When: fewer places are left than the guest asks for. The answer is "This party is full.", and the page shows it as it is. Somebody who would come alone may give up.
   - Seen in the browser, with a made-up server that follows the route. Read in the route itself.
   - The table cannot find it: no state in it sends an answer.
   - It does not count against landing: this commit does not touch it. Settle it before parties are switched on.
   - Smallest fix: when there is room for fewer, say how many places are left. Not tried.

### Minors

3. [minor, older] `_components/GuestParty.tsx:115`; `routes.ts:319`. **Approval switched on later: those who had answered before are in without being let in, and can still change their answer.** The host reads "...only for guests you let in." It is minor because it is a closed group that the host already had, and they are counted on the page. Seen in the browser. Main too: a like sentence. Smallest fix: words for the owner, or ask again at the server. Not tried.

4. [minor] `_components/GuestParty.tsx:110`. **No test notices if `&& !!code` goes.** It keeps somebody who opened the party from their list, and signs out, from being asked to RSVP without a link. The code is right today. Smallest fix: one test. Main too: the condition is there, also without a test.

5. [minor] `_tests/guest-truth.test.tsx`. **The table does not hold every state that the server can give.** See section 1. All of these were read and are true but for findings 1 to 3. Smallest fix: add "has begun" and "blocked" to the table, and let the rules for who gets the address follow the server.

6. [minor, main too, not from this commit] `apps/web/test/ask-signed-in.test.tsx:75` and `:176`. **One test of the search page failed once in the first run of the whole web app.** Its wait is 8 short rounds, the same cause as finding 4 of round 1. Then green: 3 of 3 alone, 10 of 10 beside four busy programs, and in the second whole run. Smallest fix: wait until it is so, as in `guest-watch.test.tsx`. Not tried.

7. [minor, main too] `_components/GuestParty.tsx:59`. **A host with no name: "Ask The host." and "So The host knows who's coming."** True, but with a capital in the middle. Seen in the browser. Smallest fix: a small "the" inside a sentence. Not tried.

## 1. The table, and 42 states read in a browser

Does it hold every state? **No.** What it crosses is crossed well, and the server's part comes from the server's own code. Not in it: a party that has begun and is not over; closed and full together; somebody blocked; refused by the server; a listed place in place of an address; a second host; plus-ones that are used; one place left; no deadline, no area, no name of the host; nobody going yet; the names hidden; the form open while things change; the sign-in ended by the server; and sending an answer.

A real browser (Chromium), the built site with parties on, and a made-up server that runs `read.ts` itself. Each page was read whole, with what a tap opens.

| States read | True? |
| --- | --- |
| Has begun: let in, waits, not signed in, host with one waiting | yes, 4 of 4 |
| Closed and full (host with the link off too; first look) | yes, 2 of 2 |
| Bare invite, form open; no host name (twice, finding 7) | yes, 3 of 3 |
| A listed place: let in, waits; names hidden; nobody going yet; going + 2 | yes, 5 of 5 |
| One place left, asks for two | **no**, finding 2 |
| Blocked: page open, and opened anew | yes, 2 of 2 |
| Approval switched off with no room: who waits; somebody new; who was let in | yes, 3 of 3 |
| The same party, the host | **no**, finding 1 |
| Taken off after Can't go; told no, then called off; called off, host; called off, never answered | yes, 4 of 4 |
| Over: before its set end; Can't go; waits with no answer for a minute; signs out | yes, 4 of 4 |
| Sign-in ended by the server, closed and link off; signs out of a full party; host signs out, full and link off | yes, 3 of 3 |
| Form open while the day, the question and the plus-ones change; form open with no answer for a minute; RSVPs close under the form | yes, 3 of 3 |
| Deadline within the hour; refused by the server; Can't go with no answer for a minute | yes, 3 of 3 |
| Second host, two waiting, full, then link off; host with the main sign-in only, link off, then no answer | yes, 2 of 2 |
| Full, a Maybe wants Going; a guest with the main sign-in only (known limit) | yes, 2 of 2 |

40 of 42 are true. Finding 3 was read apart from these.

## 2. The address again

The page was looked at on every change, so a short flash would have been seen. Times are from the change to the address being gone.

| What happened | Address gone after | Came back? |
| --- | --- | --- |
| Called off; taken off; blocked; address taken away | within one reading, at most 10 s (seen: 3 to 5 s) | no |
| Called off, answers take 3 s | 5.3 s | no |
| Every answer takes 16 s | a minute after the last good answer | no |
| Line cut for a minute, then back with another address | a minute after the last good answer | the old one: no; the new one with the new answer |
| Somebody else signs in, 5 s line, a reading of the first person under way | at once | no |
| Somebody else signs in, line cut; Try again; line back | at once; it says at once that it failed | no |
| Slow sign-out (5 s), a reading under way | at once | no |
| Signed out in another tab | at once | no |
| Background 21 s, taken off meanwhile, 2 s line | 2.0 s after the return | no |
| Background 70 s, taken off meanwhile | gone before the return | no |
| An earlier reading of 8 s with the address in it; the person comes back; taken off | at once | no, also not when the late answer came |
| Three readings answered in the wrong order, called off | 3.0 s, with the newest answer | no |
| Left and back, page kept (events made by hand) | gone before it was left | no |
| Left and back in the browser, taken off; signed out, then back | never shown | no |
| Over with the address, then taken off | 2.7 s: still read every 10 s | no |
| Refused, line cut, Try again, back and taken off | with the refusal; it failed at once after the tap | no |
| Called off, line cut for a minute, back | with the call-off | no |
| Says Can't go, 3 s line | at once, the form takes its place | no |

Called off and left alone: 1 reading in 62 seconds.

## 3. Findings 4 to 12 of round 1

| # | Now |
| --- | --- |
| 4 | closed: 20 of 20 alone, 10 of 10 beside other work |
| 5 | closed: a new answer stands while the slow one is still on its way. The host with the main sign-in only: a true row |
| 6 | closed, both ways, seen in the browser |
| 7, 8, 9 | closed, seen in the browser |
| 10 | closed by tests; not tried again in the browser |
| 11 | closed: called off about once a minute; over with the address still every 10 s |
| 12 | closed: each of the five turns a test red when it is taken out |

Findings 1 and 3 are closed. Finding 2 is closed for guests; for the host see finding 1 here. The two new rows in `docs/OPEN-ITEMS.md` are true.

## 4. Tests

Tests: pass

- Whole web app, first run: `Test Files  1 failed | 233 passed (234)` / `Tests  1 failed | 3209 passed (3210)`, `vitest exit 1` (finding 6, not a party test)
- Whole web app, second run, same code: `Test Files  234 passed (234)` / `Tests  3210 passed (3210)`, `vitest exit 0`
- Types: `types exit 0`. Lint: `lint exit 0`.
- Size check: 67 pages measured, 0 over, `Budget kept.`, `size exit 0`; `ok   /party/abcdefgh12: 225.7 KB of 300.0 KB`; `ok   /party/new: 217.3 KB of 300.0 KB`. No limit was changed.
- `guest-watch.test.tsx` alone: `20  Tests  90 passed (90)`. Beside three other test runs: `10  Tests  90 passed (90)`.
- Both party files on main at 1428aeb38: `Tests  96 passed (96)`.
- Red without their change: 37 changes taken out one at a time. 36 turned a test red. The other one is finding 4 here.
- Older tests: none is weaker. One expected sentence changed with its words. The wait now fails when it runs out; before, it went on in silence.

## Not checked

- The real API and its database: the server was made up from `read.ts` and the rules in `routes.ts`. No database test was run.
- Safari, Firefox, a real phone, a screen reader, a real text message.
- A page that the browser itself keeps for the back view: the events were made by hand.

## Ready rows for docs/OPEN-ITEMS.md

If finding 1 is fixed before landing, leave its row out.

| pxparty2-r2, 30 Dec 2026 | `.review/pxparty2-r2.md`, finding 1; apps/web/app/(guest)/party/_components/GuestParty.tsx (`letsIn`); `_tests/guest-truth.test.tsx` | With approval switched off and somebody still waiting, the host reads that the address is only for guests they let in. New guests get it without that. Use the "Going or Maybe" sentence for the host, and put the two rules of the table right (tried, green). **Must be fixed before parties are switched on.** | major |
| pxparty2-r2, 30 Dec 2026 | `.review/pxparty2-r2.md`, finding 2; apps/api/src/modules/parties/routes.ts (`rsvpParty`) | A party with fewer places left than a guest asks for is called full. Say how many places are left. Older than this work. **Must be fixed before parties are switched on.** | major |
| pxparty2-r2, 30 Dec 2026 | `.review/pxparty2-r2.md`, finding 3; apps/web/app/(guest)/party/_components/GuestParty.tsx; apps/api/src/modules/parties/routes.ts | When approval is switched on later, guests who answered before stay in without being let in. The host's sentence about the address does not say so. Words for the owner. | minor |
| pxparty2-r2, 30 Dec 2026 | `.review/pxparty2-r2.md`, findings 4 and 5; apps/web/app/(guest)/party/_tests | No test notices if somebody without a link is asked to RSVP after a sign-out. The table leaves out a party that has begun, and somebody blocked. The page is right in all of these today. | minor |
| pxparty2-r2, 30 Dec 2026 | `.review/pxparty2-r2.md`, finding 6; apps/web/test/ask-signed-in.test.tsx (`settle`) | The test "renews an old sign-in first" failed once in a run of the whole web app, because it waits too short a time. Wait until it is so. | minor |
| pxparty2-r2, 30 Dec 2026 | `.review/pxparty2-r2.md`, finding 7; apps/web/app/(guest)/party/_components/GuestParty.tsx | With no name of the host, "The host" keeps its capital inside a sentence. | minor |

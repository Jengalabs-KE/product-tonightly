# pxparty2, review round 1

Round: 1 of 2
Reviewed commit: 27615bc71c521d06498ff68cc3dbabca1778e64b (against main at 759958350; merge base 00cdd2d45; it merges with main without a conflict)
Blockers: 0
Majors: 3
Minors: 9
Tests: pass
Verdict: may it land: **no**. The address itself is safe in every case tried. Three sentences are not true in some states. Each is a change of a line or two.

The reviewer did not write this change. Report only: no code was changed. Made-up people and addresses only. Parties stay switched off.

Files are under `apps/web/app/(guest)/party/`, unless a full path is given. "Tried" means: tried in a copy that was thrown away.

## Findings

### Majors (all three are a false word; none shows an address)

1. [major] `_components/GuestParty.tsx:145-146`. **A party that is not full is called full.**
   - When: the host has switched the link off, and a guest who had answered then signs out, here or in another tab. The page says "This party is full. Ask Amani if there's still room."
   - Why: the page now keeps the newest facts after the sign-out. With the link off, the server says "not joinable" for a reason other than full.
   - Seen in the browser, both ways of signing out. Main too: no. Main keeps the facts from when the page was opened.
   - Smallest fix: say "full" only when the page has nothing but the first preview: `code && !latest ? "This party is full" : "Already answered?"`, and leave out "still room" when there is a `latest`. Tried: a new test for it goes green, and red without the fix; all others stay green.

2. [major] `_components/GuestParty.tsx:214`. **With no approval asked, the page says "The address is only for guests who say they're coming." A guest who answers Maybe gets it too.**
   - Who reads it: guests before they answer, and the host. A host is told that fewer people see the home address than really do.
   - The server gives it to Going and Maybe on purpose (`apps/api/src/modules/parties/read.ts`, `seesDetails`). Seen in the browser with a Maybe.
   - The same sentence is also untrue the other way round: if the host stops asking for approval while the party has no room, a guest who said Going can stay waiting. They read it and have no address.
   - Main too: no, the sentence is new.
   - Smallest fix: "The address is only for guests who answer Going or Maybe." It is for the owner to word. Tried: green with that one test's words changed. For the waiting guest, use the "lets in" sentence.

3. [major] `_components/GuestParty.tsx:181`. **The host reads "Guests answer on this page, from the link you share." also when the link is off, or RSVPs are closed.**
   - Nobody new can answer then, and the host would go on sharing a link that does not open. The page has both facts (`view.host.linkOn`, `party.rsvpOpen`).
   - Seen in the browser with the link off. For closed RSVPs: read in the code. Main too: another sentence stands there, which does not speak of the link.
   - Smallest fix: "Your link is off. New guests can't open it." when it is off, and "RSVPs are closed." when they are. Not tried.

### Minors

4. [minor, please fix before it lands] `_tests/guest-watch.test.tsx:61` and `:456`. **One new test fails now and then: "signed in to Plansy, not on the link: known, and never asked to RSVP".**
   - The file alone, run again and again: red in 4 of 10 runs, then in 1 of 9. While a build ran beside it, two of the three kinds of host test were red. The run of the whole web app was green.
   - Why: `until` gives up after 50 short rounds, before the files the page loads later have arrived. The page itself is right.
   - Smallest fix: wait longer (1000 rounds). Tried: 12 of 12 runs green.

5. [minor] `_lib/party-watch.ts:119-124`; `apps/web/app/(guest)/_lib/api.ts:26`. **A slow earlier reading holds up the next one.**
   - The browser keeps a second request for the same address waiting until the first one ends. So "read at once when the person comes back" is not at once on a slow line. Seen: 12 seconds later instead of at once.
   - The limit of one minute still holds, and an old answer never won over a new one.
   - Smallest fix: `cache: "no-store"` on the readings. Tried with two bare requests in the browser: the second answered after 6 ms instead of 3.8 s. Not tried in the page. Main too: the shared caller is the same, but main never relied on it here.

6. [minor] `_lib/party-watch.ts:135` and `:154`. **"Try again" can show the waiting picture for up to a minute.** After a refusal, with the line then cut, the page does not say that it failed until the last good answer is a minute old (seen: 60 s). The same can happen when somebody else signs in and the line is cut (read in the code). No address is shown.
   - Smallest fix: set `askedAt.current = 0` where the page is refused, and where somebody else is met. Not tried. Main too: no.

7. [minor] `_components/GuestParty.tsx:132`. **Over, let in, no address: "Amani hasn't added the address yet. It shows here when they do."** The server takes no change after the end, so it never will. By the letter this is a false word too; it is counted as minor because the party is over and nobody acts on it.
   - Smallest fix: do not show that card when the party is over. Not tried. Main too: a like sentence.

8. [minor] `_components/GuestParty.tsx:116`. **Called off, and the top of the page still says "3 people going".** Main too: yes.
   - Smallest fix: leave the count out when it is called off. Not tried.

9. [minor] `_components/GuestParty.tsx:174`. **With no answer for a minute, the host reads "with the address if you're on the list".** Those words are for a guest.
   - Smallest fix: leave out that half for the host. Not tried. Main too: no.

10. [minor] `_components/HostLook.tsx:27`; `_components/GuestParty.tsx:63`. **A guest who is signed in to Plansy, but not on the link, waits for the host check before they can RSVP.** The form shows, goes away, and comes back when the server has answered, or after 15 seconds. Seen on a slow line: 8 seconds.
    - Smallest fix: a shorter limit for this one question, or keep the form until the answer is "host". Not tried. Main too: no.

11. [minor] `_lib/party-watch.ts:205`. **A page of a party that is called off or over goes on reading, 360 times an hour while it is seen.** Harmless for the limits (600 a minute for each person), but not needed so often.
    - Smallest fix: once a minute then. Not tried. Main too: no.

12. [minor] `_tests/guest-watch.test.tsx`. **Five things are right in the code, but no test would notice if they went:** that the first person's address goes at once when somebody else signs in, before the new answer comes; that an answer arriving during a slow sign-out does not count; that the person is looked at again when an answer arrives; that a late failure does not count; and the new sentence in `PartyGone.tsx`. The first two guard an address, so they should have a test. The first was seen to work in the browser; the second was read in the code.

## 1. The address: when it goes, and whether it comes back

A real browser, a built site with parties on, and a made-up server that follows the rules in `read.ts` and `routes.ts`. The page was read on every change, so a short flash would have been seen.

| What happened | Address gone after | Came back? |
| --- | --- | --- |
| Called off | 9.6 s | no |
| Taken off the list | 9.5 s | no |
| Blocked, either side (the server gives one answer for both) | 9.5 s | no |
| Address taken away by the host | 9.5 s | no |
| Address, day and time changed | the new ones stood after 9.5 s, no reload | the old one: no |
| Link switched off, the guest had answered | stays, and should: the server still gives it | - |
| Sign-in ended by the server | 9.4 s | no |
| Signed out in another tab | 0.1 s, in both tabs | no |
| Another person signs in in another tab, slow line | at once, before their own answer | no |
| Line cut | 59.5 s | only with a new answer |
| Line cut, then back, address changed meanwhile | the new one at once | the old one: no |
| Slow line, 3 s an answer, called off | 12.6 s | no |
| Slow line, 16 s an answer | 59.4 s, then "We can't check this right now" | no |
| In the background 21 s, taken off meanwhile | at once on return; no reading while unseen | no |
| In the background over a minute, slow answer | gone before the return; the new one after 2 s | the old one: no |
| Late answer after a newer question | the newer one won; finding 5 on the time | no |
| Back view, page kept by the browser | gone before it was left; the kept page held none | no |
| Back view, as the site is served | the browser loads the page anew; none shown | no |
| Signed out, then the back view | none; the sign-in form | no |
| Two tabs, taken off | 9.3 s and 9.8 s | no |

"In the background" was made by telling the page that it is not seen; the browser used here never hides a page by itself.

## 2. The table of sentences

The table in the hand-over was read against the server's rules and in the browser: waiting, let in, no address yet, told no, can't come, called off, over (let in, waiting), blocked, link off, signed out, full, closed, no answer. It is true but for findings 1, 2, 3, 7 and 9. Missing from it: "This party is full" and "RSVPs are closed" for somebody signed in who has not answered (both true), a guest who answers Maybe, and the link switched off seen by the host.

## 3. Typing, focus and calls

- Typed words, the place of the cursor and the focus stay through a reading, and the field is the same one. A reading that brings nothing new changes nothing in the page, so nothing is read out again.
- Calls in an hour, with the clock moved on: 360 when seen, 0 when not seen, 360 when called off.

## 4. The host, plus-ones, and parties off

- The host, with the main sign-in only, is known, is not asked to RSVP, and sees no address. Called off is right. See findings 3 and 9.
- Plus-ones: "Plus-one welcome" for one, "Bring up to 2" for two, nothing for none. True.
- Parties off (the same built site without the setting): the party page, the page to make one and the picture answer 404, "Page not found", with no word of a party. The API then answers "not found" too (read in `off.ts`, not run), and an open page treats that as an ended link.

## 5. Tests

Tests: pass

- Whole web app, once: `Test Files  233 passed (233)` / `Tests  3176 passed (3176)`, `vitest exit 0`
- Types of the web app: `types exit 0`. Lint, the party folder only: `lint exit 0`.
- First screens: `Budget kept.`, `size exit 0`; `ok   /party/abcdefgh12: 225.4 KB of 300.0 KB`; `ok   /party/new: 217.3 KB of 300.0 KB`. No limit was changed.
- The new file alone, again and again: 6 of 10 runs `Tests  62 passed (62)`, 4 of 10 `Tests  1 failed | 61 passed (62)` (finding 4).
- Red without their change: 38 changes taken out one at a time. 31 turned a test red. Of the other seven, five are finding 12, and two are guarded a second way in the code, so nothing is seen on the page. The two for the host check were judged by the host tests, which finding 4 is about.
- No older test was changed, so none is weaker.

## Not checked

- The real API and its database: the server was made up from its code. No database test was run.
- Safari, Firefox and a real phone. The phone app.
- A computer that sleeps with the page in view. From the code, the next reading takes the address away.
- The text message of a real sign-in, and a screen reader.

## Ready rows for docs/OPEN-ITEMS.md

For what is not fixed in round 2:

| pxparty2-r1, 30 Dec 2026 | `.review/pxparty2-r1.md`, finding 5; apps/web/app/(guest)/_lib/api.ts (`timedFetch`) | On a slow line, a reading of the open party page waits for the one before it, so a change shows some seconds later than it could, always within the minute. Ask with `cache: "no-store"`. | minor |
| pxparty2-r1, 30 Dec 2026 | `.review/pxparty2-r1.md`, findings 6 and 10; apps/web/app/(guest)/party/_lib/party-watch.ts, `_components/HostLook.tsx` | Two waits that are too long: up to a minute after "Try again" with no line, and up to 15 seconds before a guest who is signed in to Plansy can RSVP. | minor |
| pxparty2-r1, 30 Dec 2026 | `.review/pxparty2-r1.md`, findings 7, 8 and 9; apps/web/app/(guest)/party/_components/GuestParty.tsx | Words on the party page: over with no address still says it will show; called off still counts who is going; the host reads words meant for a guest when there is no answer. | minor |
| pxparty2-r1, 30 Dec 2026 | `.review/pxparty2-r1.md`, finding 11; apps/web/app/(guest)/party/_lib/party-watch.ts | An open page of a party that is over or called off reads as often as before. Once a minute is enough. | minor |
| pxparty2-r1, 30 Dec 2026 | `.review/pxparty2-r1.md`, finding 12; apps/web/app/(guest)/party/_tests/guest-watch.test.tsx | No test would notice if the first person's address stayed when somebody else signs in, or came back during a slow sign-out. The page is right today. Add two. | minor |

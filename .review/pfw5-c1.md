# pfw5-chk: check of the guest-voting fix (round 2)

Round: 2
Findings: 5
Blockers: 0
Majors: 0

Reviewed: `pfw5-fix1-brbxqy` at `d556a25b`, on a local merge with `origin/main` at `edefa82f` (clean merge, not pushed).
Reviewer: a session that did not write this code. Report only; nothing was fixed.

In short: all three majors from round 1 are closed. Minors 4 and 6 to 9 are closed as said. Minor 5 is closed except for one case (finding 1). The fix broke nothing I could find near it.

## The three majors

1. **A guest's last tap dropped: closed.** A repeat is skipped only when it is the newest waiting tap. Both round 1 triggers pass in the browser, and so does the open vote. I also played 58 random runs of up to five quick taps in the one-tap plan and the open vote, with saves held up by 50 to 250 ms. In all 28 one-tap runs the saved answer was the last tap. The open vote gave two kinds of odd end, findings 2 and 3.
2. **An unsent vote looks saved: closed.** "Saving your answer…" shows while anything waits and goes when the queue is empty. I left the page with one vote sent and one waiting: the sent one was kept, the waiting one was not, and the line was on screen when I left. The hand-over now says this.
3. **The web build breaks with "I decide": closed.** Trial merge of main, this branch and `tonightly-product-build-8q5xiw` (`af65f86e`): typecheck and build both pass. Files in conflict: `STATUS.md`, `apps/web/app/(guest)/_styles/guest-v2.css` and, new since main moved, `apps/api/src/modules/votes/routes.ts`. The last one conflicts without this branch too. I kept main's side only to run the build; the person landing "I decide" must settle it properly.

## Minors from round 1

| # | State |
| --- | --- |
| 4 late read | Closed. All reads outside the queue drop their result if a change was made since. |
| 5 old failure shown | Closed for the same place. Open for a pick and "I can't make it" (finding 1). |
| 6 "it failed" when not known | Closed. The card is read before anything is said. |
| 7 "You're in." while "can't" waits | Closed. |
| 8 invite card moves | Closed, by reading. |
| 9 "Loading…" in a busy area | Closed. |
| 10, 11 | Left for "I decide", as said. |

## Findings

1. [minor] `apps/web/app/(guest)/_components/guest/GuestApp.tsx:117`. **In a one-tap plan the page can still show an old failure over a newer answer that saved.** `replaced()` looks only at the same key, and a pick and "I can't make it" have different keys.
   - Trigger: tap "I can't make it", then a place, while the first save is slow; the first fails with a 503, the second saves. The page says "You're in." with "That didn't work on our side. Try again in a moment." under it. The other way round shows "Your vote for Saffron Yard didn't save" on a page that rightly says the guest can't come.
   - Smallest fix: in a one-tap plan, also stay quiet when any newer pick or answer is waiting (`newer().length > 0`).

2. [minor] `_lib/guest/choices.ts` (`choose`), with `apps/api/src/modules/guests/routes.ts:447`. **Open vote: "can't", In, then Pass on the same place, all before the first save ends, leaves the guest out.** The Pass replaces the unsent In, and the In was what brought the guest back. The API then refuses the Pass ("You said you can't make it. Tap I'm in to vote."), so the page does tell them. The browser run used the mock, which accepts the Pass; the refusal is by reading the API. Round 1's code did the same.
   - Smallest fix: do not replace a waiting In when an "out" is ahead of it in the queue.

3. [minor, there before] `_components/guest/Parts.tsx:150-153`. **Two taps on "I can't make it" 250 ms apart end as "You're coming"** when the first save is quick. "Actually, I'm coming" takes the same spot as soon as the answer is saved. From reading, the earlier page swapped the buttons in the same place too.
   - Smallest fix: ignore taps on the new button for about half a second after the swap.

4. [minor] `_styles/guest-v2.css` (`.pg-saving`). The line is fixed 8 px from the top, over the page's top bar, and flashes on every quick save. It does not block taps. Smallest fix: show it after about 300 ms.

5. [minor] `GuestApp.tsx:95`. A first tap is a join and then a vote. If the guest leaves during the join, they have joined with no vote. `keepalive` cannot help, as the vote was never sent. The hand-over's limit covers it in general words; no fix needed before landing.

## Tests

On `main` + the fix, on a Mac:

```
guest tests            Test Files  26 passed (26)    Tests  273 passed (273)
apps/web typecheck     exit 0
lint, changed files    exit 0
apps/web build         exit 0
guest browser tests    58 passed (1.5m)
first screen           57 measured, 0 over 300.0 KB; biggest /plans/<id>/booking at 299.1 KB
```

The first-screen script was run on two other ports because its own were in use; nothing else in it was changed.

On `main` + the fix + "I decide":

```
apps/web typecheck     exit 0
apps/web build         exit 0
```

Not run: the full web suite, database tests, the browser walk on the real API, a real phone, a real screen reader.

Tests: pass
Verdict: ready to land. The five minors can go to the open list.

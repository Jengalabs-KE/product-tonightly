Round: 1
Findings: 11
Blockers: 0
Majors: 3

Reviewed: `origin/claude/pfw5-product-tonightly-u30nzk` at `7b68ce6a`, on a local merge with `origin/main` at `71d9a0ed` (clean merge, not pushed).
Reviewer: a fresh session that did not write this code. Effort high. Report only; nothing was fixed.

In short: a tap is now shown at once and sent in turn, and most of it holds. But a fast change of mind can save the wrong answer, and a vote that has not been sent looks the same as a saved one. Both are new with this branch: before it, the buttons were off while a tap was saving. A third fault appears only when `idecide` lands too: git merges the file without a conflict and the web app then does not build.

Findings 1 to 6 were played in a real browser (Chromium, 390 wide) on the built page with the local made-up plans, unless a line says "by reading".

## Findings

1. [major] `apps/web/app/(guest)/_lib/guest/choices.ts:64`. **A guest's last tap is dropped, and the opposite answer is saved.** `choose` ignores a tap when the same choice is still waiting under its own key, even when a tap under the other key came after it. In a one-tap plan, "I can't make it" and a pick have different keys.
   - Trigger A, with the first request slow: tap "I can't make it", then "I'm in" on a place, then "I can't make it" again. Sent: out, then in. The page ends on "You're in. Your pick: Saffron Yard." and a reload says the same. The guest's last word was "can't".
   - Trigger B: tap "I'm in" on Lantern House, then "I can't make it", then "I'm in" on Lantern House again. Sent: in, then out. The third tap does nothing on screen and the guest ends as out.
   - Open vote, by reading: the same happens with In on a place, "I can't make it", then In on that place. There `Parts.tsx` (`VoteOptions`) also swallows the tap, because the place still shows In.
   - Smallest fix: skip a repeat only when it is the newest entry in `saving`; otherwise put it at the end and send it. In `markedOptions`, a later "out" should also clear earlier In marks in an open vote. Add both triggers as tests.

2. [major] `apps/web/app/(guest)/_components/guest/GuestApp.tsx:78-105`, `Parts.tsx` (`SimpleOptions`, `VoteOptions`), `_lib/guest/client.ts:24-31`. **A vote that was never sent looks saved, and leaving the page loses it.** Votes go one at a time. A waiting vote has the same look and the same `aria-pressed` as a saved one, a one-tap pick says "Picked", and the page says "Your votes save as you go". No word such as "Saving" is on screen.
   - Trigger: open vote, slow line, tap In on three places, reload before the first is answered. All three showed as pressed. Only the join and the first vote had been sent; after the reload none was there. (My test also held the first vote, so its loss proves nothing. The other two were never sent.)
   - On a stalled line it lasts longer than the hand-over says. It says a mark can stay "up to 15 seconds". Three waiting taps took 15, 30 and 45 seconds to be put back. By reading, a first tap can take 30 on its own (join, then vote).
   - Smallest fix: while `saving` is not empty, show one line, "Saving your answer…", with `role="status"`, and let it go when the queue is empty. Add `keepalive: true` to the changes in `client.ts`, so the one on the wire survives leaving. Correct the known limit in the hand-over.

3. [major, on landing with `idecide`] `apps/web/app/(guest)/_components/guest/GuestApp.tsx:299` with `IDecideGuest.tsx:243` on `claude/tonightly-product-build-8q5xiw`. **The web app does not build once both are in.** This branch makes `saving` a required prop of `ItsOn`; `IDecideGuest` calls `ItsOn` without it. Git reports no conflict there. `next build` stops with `TS2741: Property 'saving' is missing`.
   - Smallest fix: `saving={null}` in `IDecideGuest`, or make the prop optional with `null` as its default. With that one change the combined tree type-checks, builds and passes the browser tests.

4. [minor] `GuestApp.tsx:48`, `Extras.tsx:169`. **A late read can overwrite a newer answer.** When a vote is refused because the plan was just decided, the card is read again with no check that it is still current. The 15-second refresh has that check (`queue.version()`); these two reads do not.
   - Trigger: a vote gets 409 `plan_closed`, the guest taps "I can't make it", that saves, then the slow read lands. The page went from "You can't make it" back to "You're coming" with no error, while the server had out.
   - Minor because it needs a lock at that moment and a read slower than the answer, and the next refresh puts it right. The race was there before, but a waiting tap now goes out in the same moment as the read. Fix it together with 1 and 2.
   - Smallest fix: note `queue.version()` before the read and drop the result if it moved.

5. [minor] `GuestApp.tsx:49`, `:82-101`. **The page says a save failed when the newest one worked.** Tap In, then Pass on the same place while In is saving; In fails, Pass saves. The page shows Pass marked, which is right, with the failure message still under it. The message does not name the place either.
   - Smallest fix: do not show the error of a choice that a newer tap has replaced, and name the place in the message, as the earlier page's `VoteCard` does.

6. [minor] `GuestApp.tsx:97-101`, `client.ts:33`. **"It failed" is said when the answer is not known.** If the server saves and the reply is lost, the old answer comes back with "We can't reach the internet". In the test the page showed "Your pick: Saffron Yard" while the server had the guest as out. The next refresh corrects the mark but leaves the message. By reading: the site stops waiting for the API after 5 seconds, so the same can happen with a slow API, and a late older write could then land after a newer one. This was so before the branch.
   - Smallest fix: after a network error or a 5xx, read the card again (with the check from 4) before deciding what to show, and clear the message if the answer is there.

7. [minor] `GuestApp.tsx:92-95`, `:169`. **The full "You're in." page appears while "I can't make it" is waiting.** Tap a place, then "I can't make it": the page fills with "You're in." until the second save ends, with no sign of the last tap. Smallest fix: do not set `celebrate` when a newer choice is waiting.

8. [minor] `_components/plan/PlanApp.tsx:18-25`. By reading: on the earlier page the invite card does not "stay put". A returning member's page starts loading `PlanHome` only when it is needed, and its placeholder draws a grey card in the invite's place, then the invite comes back. Smallest fix: call `loadHome()` when the join starts, so the placeholder is seldom needed.

9. [minor] `_components/Skeleton.tsx:86`. By reading: the host form's "Loading…" sits inside `aria-busy="true"`, which tells a screen reader to hold back changes in that area, so the word may not be spoken. Smallest fix: move `aria-busy` to the grey blocks, or drop it.

10. [minor] `p/[code]/loading.tsx`. The skeleton is always the voting page. The hand-over says so for a decided plan and an ended link. After `idecide` lands it also stands in for the one-question page at `/p/<code>` and `/p/<code>/u/<version>`. Smallest fix: keep the poster and one plain card, with no two place rows.

11. [minor, on landing with `idecide`] The new "I decide" page still turns its buttons off while it saves, so two guest pages will answer a tap in different ways. Not wrong; it needs a row of its own.

## Checked and fine

- **Double tap:** one join and one vote sent, one mark.
- **Order of changes:** votes, answers, the name, the line and pitching all go one after another. A refresh that began before a change is thrown away.
- **A plain failure (503):** the mark goes, the message shows, the next tap works.
- **Removed guest:** the page shows only "Your spot on this plan has ended", and the waiting vote is not sent.
- **Decided or ended plan:** the refusal is shown and the page moves to the right one, apart from finding 4.
- **Skeletons go away:** plan, party with an unknown code, and host a party (signed out). Server reads stop after 5 seconds. A WhatsApp-style request still gets the title and `og:title` in the page head.
- **Press:** 0.85 dim and 0.97 scale on votes and buttons. Under Reduce Motion the dim stays and the scale goes. A disabled button shows no press.
- **Tick:** 0.32 s pop; under Reduce Motion a 0.15 s fade.
- **Keyboard:** Space and Enter vote, the focus ring shows, and focus stays on a vote button after it saves. After a first pick, focus is lost when the page turns to "You're in."; it did so before.
- **The narrowed browser check** (locked plan, "I'm in" under Ask Tilly) is fair. The `idecide` hand-over records the same test failing without this branch, and the new form still checks that no place can be voted on.

## Trial merges (local, not pushed)

| Branch | Alone on `main` + pfw5 | Same conflict without pfw5? |
| --- | --- | --- |
| `claude/pfgaps-fixes-q7n2at` | `STATUS.md` | Yes |
| `claude/guest-plan-persistence-5yjh9g` | `apps/mobile/src/features/onboarding/NoAccountMe.tsx`, `apps/mobile/src/features/onboarding/screens/Moved.tsx`, `apps/web/src/consumer/session/SessionProvider.tsx` | Yes |
| `claude/tonightly-product-build-8q5xiw` (idecide, hand-over says finished) | `STATUS.md`, `apps/web/app/(guest)/_styles/guest-v2.css` | `STATUS.md` yes; `guest-v2.css` is new with pfw5 |

Then all three one after another, in that order. Two more files conflict, between `guest-plan-persistence` and `idecide`: `apps/web/app/(consumer)/plans/new/page.tsx` and `apps/web/src/consumer/plan/NewPlan.tsx`. Both sides are needed in each.

- `guest-v2.css`: keep the "I decide" styles, drop that side's Reduce Motion block. The hand-over's advice is right.
- `GuestApp.tsx` and `Parts.tsx` merge by themselves with all three, and work after, once finding 3 is fixed.
- I settled the conflicts only to run the tests. The two mobile files were not type-checked or tested after that.

## Tests

On `main` + pfw5:

```
guest tests            Test Files  25 passed (25)    Tests  261 passed (261)
apps/web, all          Test Files  99 passed (99)    Tests  1722 passed (1722)
apps/web typecheck     exit 0
lint, app/(guest)      exit 0
apps/web build         exit 0
guest browser tests    48 passed (29.7s)
```

On `main` + pfw5 + all three branches:

```
typecheck and build    FAIL: IDecideGuest.tsx(243,43) TS2741 (finding 3)
```

The same tree with `saving={null}` added there, locally only:

```
apps/web typecheck     exit 0
apps/web build         exit 0
guest tests            Test Files  27 passed (27)    Tests  291 passed (291)   (run before that change)
plan view tests        Test Files  12 passed (12)    Tests  477 passed (477)
contracts              Test Files  22 passed (22)    Tests  308 passed (308)   (run before that change)
guest browser tests    52 passed (31.0s)
```

Not run: database tests, the real-API browser walks (`guest-real.e2e.ts`, `i-decide.e2e.ts`), mobile tests, a real phone, a real screen reader. The new tests miss findings 1 and 2: none taps across a pick and an answer, and none leaves the page mid-save.

Tests: pass
Verdict: not ready to land. Fix 1 and 2 on this branch, with 4 beside them. Fix 3 in whichever of pfw5 and `idecide` lands second. Then a short check round.

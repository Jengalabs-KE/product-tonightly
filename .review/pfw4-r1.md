Round: 1
Findings: 6
Blockers: 0
Majors: 0
Minors: 6
Tests: pass

Reviewed: `pfw4-product-tonightly-nv5b1y` at `48c2bcdce`, merged locally with `origin/main` at `9dda6650e` (clean merge, not pushed).
Reviewer: a fresh session that did not write this code. Effort high. Report only; nothing was fixed.

In short: the four items do what they say, and nothing here should hold the landing. Going back to Takes or Seen brings back the tab, the vibe, the cards and the scroll place. One thing got worse than main: when that second read fails, the page no longer offers "Try again" (finding 1).

What I judged against: the pfw4 brief itself is not in the repository. I used the W4 rows of `docs/design/PREMIUM-FEEL-SCORES-2026-12-22.md` (M4-09, M6-13, M8-11, M9-12), `plan/24` rows PF33 and PF34, `design/MOTION.md` and the hand-over. If the brief asked for more, this review does not cover it.

Findings 1 to 5 were played in Chromium, 390 px wide, on the built page with made-up replies, unless a line says "by reading". What main does was read from its code, not played.

## Findings

1. [minor, new with this branch] `takes/_components/TakesFeed.tsx:99,222`, `seen/_components/SeenPages.tsx:113,147`. **A failed refresh has no way to try again.** On main, coming back to Takes or Seen with a bad line showed an error with "Try again" (by reading). Now the old list shows with "We couldn't refresh this. It's what was here before." and no button.
   - Trigger: open Takes, open a Take, let the feed call fail, go back. No "Try again" on the page. The line then comes back, but changing tab and returning makes no new call, and the notice stays. Only leaving the page or reloading helps. Seen is the same.
   - Also, the same words are an "info" notice on Takes and a "warning" on Seen.
   - Smallest fix: give the notice a "Try again" that takes the tab out of `read` (Takes) or raises `attempt` (Seen). Use one tone.

2. [minor] `takes/_components/TakesFeed.tsx:143,250`. **When a reaction is put back, the reason is off the screen.** `design/MOTION.md` says "put it back and say so". The message sits at the foot of the whole list.
   - Trigger: six cards, tap Helpful on the first, let the call fail. It goes to 3, then back to 2. The message was at 1,767 px on an 844 px screen. A screen reader does hear it (`role="alert"`).
   - The place of the message is the same on main, but there the chip did not move. Now a person sees their tap undone with no reason in view.
   - Smallest fix: show the line under that card's chips, as `QuickReactions.tsx` does.

3. [minor, already on main] `takes/_components/TakesFeed.tsx:232-239`. **"More Takes" can wipe a reaction that was saved.** `loadMore` keeps the rows from when it was tapped and writes them back when the page lands.
   - Trigger: tap More Takes on a slow line, then Helpful on a card. It shows 3 and pressed, and the server says yes. When the new cards land it goes back to 2 and not pressed, though the server has it. By reading, the wrong state is now also kept for the way back.
   - Smallest fix: when the page lands, pass its rows through `refreshed(now.rows, state.rows, tapped, deleted)`, as the refresh does.

4. [minor] `takes/_components/TakesFeed.tsx:248`, `takes/_lib/feed.ts:171`. **After a failed reaction, a refresh keeps the old count.** `tapped` is never cleared, though its comment says "since the list was last read".
   - Trigger: go back to Takes, tap Helpful while the list is being read again, let the tap fail, let the read land with 9. The card stays at 2 until the page is opened again.
   - Smallest fix: take the id out of `tapped` when the call fails.

5. [minor] `takes/_components/TakesFeed.tsx:121`. **A longer place name still pushes the card down.** The held line is one line with a 96 px block.
   - Measured on Yours: names of 11 and 20 letters, no move. A 28-letter name, the card grows 22 px (shift 0.028). A 55-letter name, 44 px (shift 0.055). Many real venue names are that long.
   - Smallest fix: keep the name on one line with an ellipsis on this card, or put it on its own line.

6. [minor] `takes/`, `seen/`, by reading. **Content cuts in after the skeleton.** `design/MOTION.md`, "Loading": "then fade the content in over `state`". The new skeletons are swapped for the content with no fade. The M9-12 row does not ask for the fade, so this can go with the next pass over all the web groups.

## Item by item

| Item | Result |
| --- | --- |
| M4-09 press | Met for the files changed. A held star measured 0.97 and 0.85, in over 120 ms. Under Reduce Motion it only dims. The tap still sets the stars. Not done: `NoAccountMe.tsx`, `PrivacyScreen.tsx` |
| M6-13 way back | Met. 12 cards at once, scroll 1,855 before and after, same tab and vibe, two calls to read two pages again. Finding 1 |
| M8-11 reaction and name | Met. The tap showed within 60 ms and was put back on failure. Findings 2 to 5 |
| M9-12 loading | Met for the files changed. The tag row held 106 px and stayed 106 px; shift on Write a Take 0.003. Not done: `me/privacy/` |

**Still open in W4:** Privacy keeps its 0.321 shift, the worst on the web, and `NoAccountMe.tsx` has no press work. The hand-over says another task owns those files. That fits what I see: an open branch, `pf18-fix3`, changes them. Someone must pick both up after it lands, or M4-09 and M9-12 are not finished.

## Looked for, and fine

- **Kept lists and sign-in.** Sign-out drops them. The next person saw loading blocks and none of the old cards. Nothing is written to storage.
- **One narrow case, same as main on screen:** if the stored sign-in changes to another person with no signed-out moment in between, an open Takes page keeps showing the old cards until it is left or reloaded. I forced this by hand; normal sign-out does not do it.
- **A failed first load** asks once and waits for "Try again". No loop.
- **"More Takes" and "Show more"** are off while a kept list is read again, so the two reads cannot cross.
- **A second tap on a card while its first is saving** is ignored, as on main. The hand-over says so.
- **Place names** already found are not asked for again on the way back.
- **Snapshots:** the two Plus files differ only by the new press class.
- **Rules:** made-up data only, no workflow change, no file outside group W4, no vendor name in the changed files. The branch name carries one; rename it when landing.

## Tests

On the local merge. Only `apps/web` changed and no package depends on it. `turbo` could not start in this container ("Exec format error"), so I ran the same package scripts directly. No database tests: nothing there changed.

```
apps/web  vitest run (all)       Test Files  119 passed (119)   Tests  2026 passed (2026)
apps/web  tsc --noEmit           exit 0
apps/web  eslint .               exit 0
apps/web  first-screen-check     61 measured, 0 over 300.0 KB; biggest /plans/[id] at 299.5 KB
```

- **Gap in the tests:** the new tests draw the pages once and check the helpers. None runs the page through a refresh, a failure or a "More Takes", which is where findings 1, 3 and 4 are.
- `/plans/[id]` has 0.5 KB left. This branch does not cause it, but the next change there may fail the check.

## Not checked

Safari, a real phone, the real API, dark mode and laptop width. In Safari, check that a new Take arriving at the top on the way back does not move the page.

# pf27-fix1: PF27 review round 1 fixes

Status: finished

Model: sonnet. Effort: medium. No helpers or sub-sessions.

Branch `claude/pf27-fix1-h4hrmz`: the PF27 branch plus `origin/main` at `5e35bd56`. No server change, no migration, no GitHub Actions, no pull request. Made-up data only. The branch name breaks decision 146 (vendor in the name); please rename it when you land it. The review is copied to `.review/pf27-r1.md`.

## What changed

1. **A session that ends by itself (web).** Refused refresh, passed end date and sign-out now all run one `forgetBrowser()`: it clears kept plans and opened links. With no session, nothing happens. The phone already did this.
2. **A kept plan made twice (web and phone).** The reviewer's fix a to c, no server change. A plan is marked on the device before it is sent; a clear refusal (4xx) removes the mark. A marked plan is first looked for in the account (same day and occasion, and the title when one was typed). If found, sign-in leaves it, and "Add to my account" asks "Add it again?". With no reply the words are "We couldn't tell if that plan was added. Check your plans first." On the web the move runs inside a browser lock and reads each plan again before sending.
3. **Terms first (web and phone).** A new account that has not ticked the terms gets nothing moved until the name step is saved with the box ticked. Plans and saves alike. The same holds for an account left at the name step (no first name).
4. **Opened plan's day and time (web).** Activity and Plans both ask where each link stands and update the stored title and day, keeping the order. All 20 kept links are asked about (was 10).
- Minor 5: a session ending forgets the guest cookie of each listed link.
- Minor 12, words only: "Start a plan" and "Start without an account".
- Merge with main: three conflicts (both sides added imports or a saved place's name); both kept.
- Test stub: the phone's fake API can now give an existing account a first name; one old test uses it.
- `GuestApp.tsx` was not touched by this round.

## Tests run

After the last merge of main:

```
contracts   Test Files  20 passed (20)    Tests  291 passed (291)
web         Test Files  96 passed (96)    Tests  1739 passed (1739)
mobile      Test Files  106 passed (106)  Tests  1718 passed | 2 skipped (1720)
```

- Lint and type check: pass for contracts, web and mobile.
- Guest browser checks (`kept-plans`, `guest-v2`), run before the last merge of main: `26 passed`, `2 failed`, twice in a row. The two are the old "a locked plan shows It's on" test at both sizes.
- One earlier browser run also failed "first load is light" on desktop (705157 bytes against 614400). It passed run alone, with and without this change, and in both later full runs. It looks flaky.
- Failing before the fix: web `pf27fix` `Tests 9 failed | 2 passed (11)` (the 2 are controls). Phone `pf27fix` with the old sources: `3 failed (3)`; the fourth test, added later, with the old code screen: `Tests 2 failed | 2 passed (4)`.
- Not run: API, notify and database tests (no code of theirs changed), a real phone or simulator. `pnpm turbo` does not start here, so each package was run with `pnpm --filter`.

## Done when

- Each major has a failing-then-passing test: **met.** 1: web, three ways plus the no-session case. 2: web and phone. 3: web and phone. 4: web, Activity and Plans.
- The branch contains `origin/main` and merges cleanly: **met** for main at `5e35bd56`.
- `origin/claude/pfgaps-fixes-q7n2at` (`c4b35fbb`): `GuestApp.tsx` merges by itself. Only `STATUS.md` conflicts, and it conflicts with main alone too.

## Known limits

- Two plans are still possible if someone answers "Add it again", or in a browser with no lock support with two tabs.
- A plan the account already has stays on the device until removed. Sign-in does not say so (minor 7).
- The phone does not ask for the terms again if the app is closed on the name screen and reopened (this is on main already). Nothing moves then; Plans offers "Add to my account".
- "Add to my account" is the person's own tap and does not check the terms.
- A returning account with no name that signs in on the phone with something kept is sent to the name screen, which says "This number is new to Plansy".
- Cookies of links already dropped from the list (past 20, or removed while offline) are not forgotten.

## Left, for STATUS.md (minors not fixed)

- 6: removing an opened link hides a failed cookie removal, and the guest token is not ended on the server.
- 7: a failed move at sign-in is not mentioned, and sign-out does not warn that kept plans will be lost.
- 8: the web hides a refused first pick; one gone pick drops all three.
- 9: on the phone, "Create account" under a filled New plan form throws the form away.
- 10: the phone's sign-in screen does not say what will move, and nobody can say "not mine".
- 11: an unreadable kept plan is skipped and later deleted; the stored list has no version.
- 12, rest: the web's "Same again?" row does not pass the crew on.

## Founder said

Nothing.

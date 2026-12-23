Round: 1
Findings: 7
Blockers: 0
Majors: 0
Minors: 7
Tests: pass

Reviewed: the pvven branch at `344320330` (venue page: keyboard, reload in a claim, session, tag names), on a local merge with `origin/main` at `2b0cc6331`. The merge was clean and was not pushed.
Reviewer: a fresh session that did not write this code. Effort high. Report only; nothing was fixed.

In short: a claim can be done with the keyboard alone and survives a reload at each step tried, on a phone and on a laptop. The session change is right and is better than what it replaces. No blocker and no major. Finding 1 is small and worth doing before landing: signing out in the middle of a claim leaves the person's first name in the browser tab.

"Played" means run in a real browser (Chromium) on the built site, with a stand-in API and made-up data. "In a test" means a component test of my own, which is not in the repository.

## Findings

1. [minor, fix first] `apps/web/app/(venue)/_lib/session.tsx`, `signOut`, with `_lib/draft.ts`. **Signing out leaves the unsent claim in the tab.** Played: fill in the method step, then sign out. The first name, the pasted link and the account id stay in the tab's storage until the tab is closed. Sign-out already clears the session and the device id, so this one is missed.
   - Minor because the next person who signs in does not see it on the page (played: they start at step one), and it never leaves the device.
   - Smallest fix: also remove the `tn.venue.claim.v1.` entries in `signOut`, with one test.
   - `docs/legal/06-cookie-note.md` asks for an entry before any new storage key on the web. It speaks of drafts in local storage only; add this one.

2. [minor] `apps/web/app/(venue)/_lib/format.ts`, `TAG_NAMES`. **The tag names are mended only for made-up data.** None of the six slugs is in the tags the migrations put in the database; they are in the fixtures. The venue listing now reads its tags from the database, so those six names will not appear there. The names that do appear and still read wrongly are "Gluten free", "Kid friendly" and "Self serve". Played with "Gluten free": it is unchanged.
   - I checked the migrations, not a live database.
   - Smallest fix: add `gluten-free`, `kid-friendly` and `self-serve` to the list, or correct the labels in the database.

3. [minor] `apps/web/app/(venue)/_components/claim/ClaimFlow.tsx`, the starting `phase`. **A reload can land on the terms with no link asked for.** In a test: a person picks the WhatsApp code and reaches the terms, the number is then taken off the listing, and they reload. The method changes to "a link", but the page stays on the terms, and "Send my claim" sends an empty link. By reading: the API refuses it, so nothing wrong is saved. The person sees an error and has to press Back.
   - Smallest fix: when the kept method is no longer allowed, start at the method step.

4. [minor] `apps/web/app/(venue)/_lib/radios.ts` and `upDown` in `Shell.tsx`. **The arrows are taken even with Alt, Ctrl or Cmd held.** In a test, for the choice cards: Alt+Left, which is "back" in many browsers, is stopped and picks another card instead. The sidebar has the same gap, by reading.
   - Smallest fix: return early when `altKey`, `ctrlKey` or `metaKey` is set.

5. [minor] `apps/web/app/(venue)/_tests/`. **Five of the six things I broke on purpose were not noticed.** All 98 venue tests still passed with each of these:
   - the arrow keys taken off "How guests book";
   - the arrow keys taken off "Remove or correct";
   - no Tab stop on "Remove or correct" while nothing is picked, so the keyboard cannot reach it;
   - the sidebar leaving without asking about unsaved changes;
   - a claim by documents staying on its step after a reload.

   The sixth, the comparison of the refused token, was caught. The first four work today (played). The fifth I only read: documents are not open yet.

6. [minor] `apps/web/app/(venue)/_components/Shell.tsx`, `open`. **Down and then Up at once leaves the focus and the page apart.** Played: from Listing, press Down and Up before Menu opens. Menu opens and the focus is on Listing. Another key press puts it right. By reading, Left and Right in the kit do the same.
   - Smallest fix: compare with the section last asked for, not the one on screen.

7. [minor, there before] `apps/web/app/(venue)/_lib/session.tsx`, `retrying`. **A refused call can be tried again under a different account.** In a test, on this branch and on plain `main`: if the account in the tab changes while a call is on its way, the second try uses the new account. It needs a very slow answer and a change of account within that time. This branch did not cause it, but it changes these same lines.
   - Smallest fix: keep the account id with the token that was sent, and do not try again if it has changed.

## Sign-in and personal data, tested hardest

In a test, all as they should be on this branch:
- two calls refused one after the other: one renewal (plain `main` renewed twice);
- another tab has already renewed: its token is used, with no second renewal;
- the shared API client as well as the venue one: one renewal, one more try, the device id sent each time;
- the renewal is refused: signed out, storage cleared;
- the API is down: the session is kept and there is no loop;
- answers 403 and 500 are not tried again;
- signed out while a call is out: its refusal starts no renewal and brings no session back.

The terms: a tick is kept for the same person, venue and terms version only. A new version is asked again. The tick and the choices are gone once the claim is sent. Payments are not touched.

## Checked and fine

- Keyboard only, 390 and 1280 wide: a claim by link from start to sent, with a reload at the method step, the terms and the waiting step. Tab stops once in the group and then leaves it. No page errors.
- Progress on phones: all four names show at 320, 390, 768 and 1023 wide, in light, and in dark at 390. No sideways scroll. It takes 104 px, plus the gap, above the step.
- Sidebar at 1280: Down goes through all five sections and round to the first, and the focus stays on the tab. With unsaved changes it asks once, and "stay" stays.
- On a phone, Up and Down on the tab bar do not change the page.
- The builder's tests for items 1 to 4 and 6 do fail on plain `main`, as the hand-over says. I did not repeat that for item 7.

## Tests run on the merge

Only `apps/web` changed, and no other package depends on it.

- Web tests: `Test Files  130 passed (130)`, `Tests  2098 passed (2098)`
- Venue tests alone: `Tests  98 passed (98)`
- Type check (`tsc --noEmit`) and lint (`eslint .`) of `apps/web`: clean
- First-screen check: `First screens: 61 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 300.0 KB.`

The plan page is at the limit, so the next change to it may fail this check. This branch does not touch that page.

`main` moved to `c12aff4cd` during the review. The branch still merges cleanly, and I ran the same checks again on that merge: `Test Files  130 passed (130)`, `Tests  2100 passed (2100)`, type check and lint clean, first screens the same line as above. The browser checks and my own tests were done on the first merge only; the new commit does not touch the venue page.

## Not checked

- The WhatsApp code route in a browser. Its opt-in step was tested by the builder.
- `_e2e/f10.mjs`, with the real API and database. The builder did not run it either.
- A real phone, Safari, and a screen reader.
- The database tests: no database code changed.

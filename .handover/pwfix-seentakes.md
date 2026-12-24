# pwfix-seentakes: following, Takes for friends, Seen's words, and the new Take page

Status: finished
Branch: `claude/pwfix-seentakes-24rzf7`, from `origin/main` at `232fbb6`.
Model and effort: as the brief set them; effort medium. (The model's name is left out: this repository's files do not name AI tools.)

## What changed (web only; no API, contract or migration change)

- **D, a follow can be undone.** Find friends shows Unfollow in place of the plain word "Following". A new list, "Others you follow", holds people you follow who are on no plan or crew with you (by an invite link, for one). After Unfollow the person stays in the list with Follow, so a slip is one tap to put right. The invite page has Unfollow too.
- **H, a Take for friends opens.** The public page still asks as a visitor. When it finds nothing, the page asks again as the person signed in, and our API decides. The photo goes the same way, with the person's sign-in, which is sent to our API only. Everyone else sees the same "We can't find that page" as for a Take that never was. A signed-out visitor also gets a Sign in link that comes back. A Take being checked opens for its writer and says so.
- **I, no promise of friends' nights out.** Words changed on Seen (heading, empty, signed out), the invite page (before and after Follow) and the Seen row on Me. No sharing was built.
- **J: privacy fault, details held back.** A fault that fits the report was found on the page and fixed. The report gives no details, so whether it is the very same one needs the walker's word.

Files: `apps/web/app/(consumer)/seen/` (`page.tsx`, `_components/SeenPages.tsx`), `apps/web/app/(consumer)/takes/` (`[takeId]/page.tsx`, `[takeId]/not-found.tsx` new, the photo route, `_components/TakeArticle.tsx` new, `_components/Composer.tsx`, `_lib/takes.ts`, `_lib/compose.ts`), `apps/web/src/consumer/me/Me.tsx`.

## Tests run

Made-up data, with a stand-in for the API.

- New tests on the old code, `takes/_tests/who-sees.test.tsx` and `seen/_tests/follow.test.tsx`: `Tests  17 failed | 2 passed (19)`. The 2 that passed are guards that must hold before and after: a member who may not see a Take, and signing out.
- With the fix, those two files plus all of `takes`, `seen` and `src/consumer/test`: `Test Files  37 passed (37)`, `Tests  584 passed (584)`.
- Type check of the web app: clean. Lint of the changed folders: clean.
- First-screen check: `First screens: 62 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 297.2 KB.`
- Real browser, 393 x 852, against a stand-in API: a friend sees the Take and its photo; another member and a visitor see "not found". No sideways scroll.

## Done when

- D, a follow can be undone: yes, test failed first.
- H, opens for writer and friends with its photo, and for nobody else: yes, test failed first.
- I, no promise that nothing can show: yes on the web, test failed first.
- J: a fitting fault found and fixed, test failed first; to be confirmed by the walker.
- Tests of changed files and neighbours, type checks, first-screen check: yes, above.

## Known limits

- The rule on who may see a Take is the API's own and was not changed. Its database tests were not run: there is no Docker here.
- "Not found" for a Take comes with status 200, because the page starts loading before the answer. The code that causes this was there before.
- The phone app's Seen pages still promise nights out (`apps/mobile/src/features/seen/Invite.tsx`, `Feed.tsx`). Not in this task.
- The full test suite was not run, as the brief says.

## What is left

- The walker confirms J, in private, and the walk of `/seen`, `/seen/find`, `/takes/new`, `/takes/[takeId]` and the invite page is done again.
- The phone app needs the same check for J.

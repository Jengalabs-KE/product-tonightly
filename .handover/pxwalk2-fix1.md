# pxwalk2-fix1: repair of round 1

Status: finished

Model and effort: the ones the brief set (effort medium). No helpers.

Started from `origin/claude/pxwalk2-build-lfynkt` (f069ee9d9) with `origin/main` (31dbdfcc9) merged in.
The check is `.review/pxwalk2-r1.md`.

## Founder said

Nothing was typed in this session after the brief.

## What changed

Paths are under `apps/web/`.

| # | Finding | Done | Held by |
| --- | --- | --- | --- |
| Major | "Open source" drawn over the source line on Ask cards | `app/(consumer)/ask/ask.css` gives the source list its 44 px tap height | `app/(consumer)/ask/source-words.test.tsx` (style), `src/consumer/e2e/specs/ask-source-link.spec.ts` (measured in a browser) |
| 1 | "I'm interested" off while the plan has no answer | offered after 3 seconds | `app/(consumer)/plus/plus-truth.test.tsx` |
| 2 | Account button at the daily limit runs off a 320 screen | its words wrap | same file, and the saved markup `tilly-limit-visitor.html` |
| 3 | "Search again" by keyboard loses the focus | the focus moves to the place name | `app/(consumer)/save-link/search-truth.test.tsx` |
| 4 | Tab name and guest button say "Get the app" | both say "About the app" | `app/(consumer)/get-the-app/words.test.tsx`; the older `src/consumer/test/brand-assets.test.ts` follows |
| 5 | A web guest is offered "I'm interested" | members only; a guest also no longer reads "You can tell us you're interested." | `plus-truth.test.tsx` |
| 6 | No test holds the new tab on the terms and privacy links | one test; `SignIn.tsx` not changed | `src/consumer/test/sign-in-new-tab.test.tsx` |
| 7 | Unsteady sign-in renewal test | waits for the Ask and its answer | `test/ask-signed-in.test.tsx` |

Older tests touched: `plus.test.tsx` and `plus-truth.test.tsx` now say their signed-in person is a member, as the
real session does; `brand-assets.test.ts` holds the new tab name. None is weaker.

### Changed words

| Where | Before | After |
| --- | --- | --- |
| Browser tab and shared links of `/get-the-app` | Get the app | About the app |
| Friend's invite page, web guest, button | Get the app to follow friends | About the app |
| `/plus/not-open`, web guest | "…Nothing has been charged. You can tell us you're interested." and the button | "…Nothing has been charged." and no button |

## Other places with the same link style

The style is in `packages/ui-web/src/explore/ExploreParts.tsx` and draws two links: "Open source" and "Why this?".
On the web it is used in three places. Two sit inside the parent that sets the height (`.p2`, through
`ExploreTheme`): the Explore card and its "Why this?" sheet. The third, the Ask card, did not, and is the one
mended. So there is no further row. The Explore card was checked by reading the code, not in a browser.

## Seen in a browser (Ask card, made-up answer)

- 320: the source line takes two rows, "Open source" sits below them. No letter is touched.
- 393 and 1440: the line takes one row, "Open source" sits below it. No letter is touched.
- The link's tap height is 44 px. Its unseen tap box reaches up over part of the source line; that is how this
  link style is made, everywhere it is used.
- The drawn words reach 2 px into the spacing of the line above (10 px without the fix), so the test allows 2 px.
- 320, visitor at the daily limit: the button's words take two rows inside the button, nothing scrolls sideways.
- Light theme only.

## Tests run

New and changed tests with the sources put back as they were (and, for minor 6, with the new tab taken out of
`SignIn.tsx` for that one run):

- ` Test Files  7 failed (7)`
- `      Tests  10 failed | 71 passed (81)`

The browser test, without the style line: `1 failed` (tap height 22, expected 44). With it: `1 passed`.

`test/ask-signed-in.test.tsx`, 20 runs one after another: `pass=20 fail=0`, each
`      Tests  27 passed (27)`.

The whole website app with the size check, once, with nothing beside it:

- ` Test Files  239 passed (239)`
- `      Tests  3141 passed (3141)`
- `First screens: 67 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.7 KB.`

Types (`tsc --noEmit`) and lint (`eslint .`) on the website app: both exit 0, no messages. No CI was run.

## Done when

- Major closed with a test: yes.
- Minors 1 to 7 closed with tests: yes (minor 7 is the repair of a test, shown by the 20 runs).
- Every changed word and the counts are in this file: yes.
- Pushed: yes.
- No test still running: yes.

## Known limits

- The browser test is with the other browser tests and is not part of `pnpm test`. Their settings start an API and
  a database, which were not available here, so it was run with a short-lived settings file that started the web
  app only, on port 5180, with the browser already installed on the machine. It answers the Ask call itself.
- Not looked at on a real phone or with a screen reader.
- The assigned branch name does not follow rule 8 of the repository's rules. Rename it when landing.

- The message of the merge commit that started this work (3d6c4aa25) is git's own, and it carries the two branch
  names, prefix and all. It was pushed with the first step and was not rewritten (no force-push). No other commit
  here has such a word.

## What is left

- One new row in `docs/OPEN-ITEMS.md`: the guest note on the account page still says "Get the app".
- The rows of round 1 in `.review/pxwalk2-r1.md` are not added: each is closed here.

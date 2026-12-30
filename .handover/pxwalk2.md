# pxwalk2: the small findings of the first-visit walk, web

Status: finished

Model and effort: the one the brief set, high. No helpers.

Started from `origin/main` at e3e7d0d6f. The walk is `.review/pwalk2-r1.md`.

## Founder said

Nothing was typed in this session after the brief.

## The table: all 21 minor findings, on today's code

5 were closed already, 11 are mended here, 5 are left with a row each. None was "no longer true" for any other reason.

Paths are under `apps/web/` unless they start with another folder.

| # | Finding, short | Today | Commit and test, or why left |
| --- | --- | --- | --- |
| m1 | Top bar says "Get the app", there is no app yet | was open, mended | `src/consumer/test/top-bar-words.test.tsx` |
| m2 | A failed place search says "No match" | was open, mended | `app/(consumer)/save-link/search-truth.test.tsx` |
| m3 | Places to pick show a raw kind and no area | was open, mended | same file |
| m4 | Group has a price and nothing says who it is for | was open, mended | `app/(consumer)/plus/plus-truth.test.tsx` |
| m5 | The "Example" tag is a full-width bar away from the prices | was open, mended | same file |
| m6 | A visitor is offered to say they are interested, with no way to | was open, mended | same file |
| m7 | A member who already asked still sees the button | was open, mended | same file |
| m8 | `/me/plan` signed out talks of something else | was open, mended | same file |
| m9 | `/me/plan` keeps the old count after an ask in another tab | was open, mended | same file |
| m10 | Screen reader words drawn over the source line | was open, mended | `app/(consumer)/ask/source-words.test.tsx` |
| m11 | Allergy warning cut at the card's edge, and a food code | closed already | ff90cbe02; `app/(consumer)/ask/ask-card.test.tsx`, `services/agents/test/ask-words.test.ts` |
| m12 | "Want me to tell you if one shows up?" | closed already | ff90cbe02; `services/agents/test/ask-words.test.ts` |
| m13 | The daily limit said twice, then "nothing matches" | was open, mended | `app/(consumer)/ask/limit.test.tsx` |
| m14 | A budget called "your needs" | closed already | ff90cbe02; `services/agents/test/ask-words.test.ts` |
| m15 | Dark theme: only the "p" of the logo on sign-in | open, left | Sign-in page, not this piece's file. |
| m16 | Terms or privacy and back clears the form | closed already | Both links open a new tab (1c0418a9e, 2a27516d0). No test holds the new tab. |
| m17 | An early second code says "Too many tries" | open, left | Sign-in words come from the server and the session code, not this piece's files. |
| m18 | "Go to Today" goes back where the person came from | open, left | Sign-in page, not this piece's file. |
| m19 | A named kept plan does not show its place | open, left | Plan features, which this piece must not change. |
| m20 | Privacy page does not list food needs or likes | open, left | The privacy page belongs to pxpriv1. |
| m21 | The foot of the page has no Terms link | closed already | 2a27516d0; `app/(consumer)/_lib/terms-listed.test.tsx` |

The `services/agents` tests named above were read, not run here.

## What changed

- Top bar: the button is named for what the page is.
- Save from a link: a failed search says so and can be tried again. Each row shows a plain kind and, when the
  place has one, its area (read from the existing public areas route).
- `/plus`: a line on who Group is for. `/plus/upgrade`: the tag sits on one row with its meaning, above the prices.
- `/plus/not-open`: a visitor gets a sign-in link that comes back. A member who asked before is told it is noted.
  The button waits for that answer.
- `/me/plan`: its own words when signed out; the count is read again when the tab is looked at again.
- Ask: Tilly's own line at the daily limit stays, and the panel under it no longer says the limit again. No
  "nothing matches" text there. A visitor gets no "Back to my plan". Source links hide their screen reader words
  (new file `app/(consumer)/ask/ask.css`).

Code outside the page folders: `src/consumer/plus/Plus.tsx` (what the plan pages draw) and
`src/consumer/components/Nav.tsx`. No changed file is changed by any of the seven held branches, apart from
`docs/OPEN-ITEMS.md`, where only this walk's row is touched. No database step, no new package, no switch,
nothing sent.

`docs/OPEN-ITEMS.md`: the walk's one row is gone; m15, m17, m18, m19 and m20 have a row each.

## Changed words, for the owner

| Where | Before | After |
| --- | --- | --- |
| Top bar button | Get the app | About the app |
| Save from a link, failed search | No match. Try the name of the place. | The search didn't work. Try again in a moment. (button: Search again) |
| Save from a link, each row | the raw kind, such as "street-food" | "Street food · " and the area's name |
| `/plus`, under the table | nothing | Group is meant for the person who organises. It can't be chosen yet. |
| `/plus/upgrade` | Example | Example, with "Prices and limits are examples, not decided yet" (words from `/plus`) |
| `/plus/not-open`, visitor | no button | Sign in to say you're interested |
| `/plus/not-open`, member who asked | You can tell us you're interested. (and the button) | We've noted your interest. |
| `/me/plan` signed out, title | Plan this with friends? | Sign in to see your plan |
| `/me/plan` signed out, text | Plans, votes and bookings need an account. It takes a phone number and a code. | Your plan and today's Tilly asks show once you're signed in. It takes a phone number and a code. |
| Ask at the limit, panel | heading "You've used today's asks"; "Tilly answers again from midnight." | both gone; "Your plans keep working…" stays. Screen readers hear the panel as "What still works". |
| Ask at the limit, below | Nothing matches / try fewer words | gone |
| Ask at the limit, visitor | Back to my plan | gone |

"Group is meant for the person who organises" comes from the feature list (`docs/product/03-feature-catalogue.md`,
R3). Please say if it should read otherwise.

## Tests run

Red without the change. All new tests, in their final form, against main's sources:

- ` Test Files  5 failed (5)`
- `      Tests  14 failed (14)`

The whole web app, first run, red:

- ` Test Files  1 failed | 236 passed (237)`
- `      Tests  1 failed | 3131 passed (3132)`
- Cause: my first change for m13 dropped Tilly's line, and an older test (`test/ask-page.test.ts`) holds that the
  page shows the server's words. The test was right. The change was turned round; the test is untouched.

The whole web app with the size check, run alone, on the final code:

- ` Test Files  237 passed (237)`
- `      Tests  3132 passed (3132)`
- `First screens: 67 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.7 KB.`
- The size check on main's sources gives the same 299.7 KB for that page. The limit is not changed.

Types (`tsc --noEmit`) and lint (`eslint .`) on the web app: both exit 0, no messages.

Older tests: none edited. Six saved-markup files of the plan pages were written again for the changed words and
layout; `plus-not-open.html` now records the button while it waits, and a new test holds that it is then offered.

No CI was run.

## Done when

- The table and the counts are in this file: yes.
- Every finding is closed or has its row: yes (5 closed before, 11 mended, 5 rows).
- Pushed: yes.
- No test still running: yes.

## Known limits

- Not looked at in a real browser or on a phone. The fix for m10 is held by a test of the style rule only.
- Area names are Nairobi's. A place without an area shows its kind only, so two such places can still look alike.
- `/me/plan`: if the second read fails, the earlier count stays on the page without a note.
- Seen on the way, not findings of this walk and not changed: a signed-in web guest on `/plus/not-open` is shown
  the button, though the server takes it from members only; a question back from Tilly still has the "nothing
  matches" text under it; the phone app has no line about Group.
- The assigned branch name does not follow rule 8 of the repository's rules. Rename it when landing.

## What is left

The five rows in `docs/OPEN-ITEMS.md`. m15 and m18 are one-line changes on the sign-in page.

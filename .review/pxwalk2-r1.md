# pxwalk2, check, round 1 of 2

Reviewed commit: `f069ee9d9ec41307d737257ed8e5a07fb86cb19b` (branch `claude/pxwalk2-build-lfynkt`), against `origin/main` at `e3e7d0d6f`

Blockers: 0
Majors: 1
Minors: 7

10 of the 11 mended findings are mended. One (m10) is mended by half, and its row is gone. The fix is one line of style.
Nothing in this branch is worse than main, apart from a short wait on one button (minor 1).

Paths are under `apps/web/` unless they start with another folder.

## Major

### 1. m10 is called mended, but "Open source" is still drawn over the source line on every Ask card

- **Where:** `app/(consumer)/ask/ask.css:2`, `app/(consumer)/ask/AskCard.tsx:22`; the cause is `linkStyle` in `packages/ui-web/src/explore/ExploreParts.tsx:19`.
- **Trigger:** `/ask`, any answer with a card that has a source link.
- **Sees:** the words for a screen reader are hidden now, which is right. The visible "Open source" still covers the lower part of "Found on Plansy listing, checked 11 days ago". The two overlap by 8 px at 320, 393 and 1440, light and dark, the same as on main.
- **The walk asked for:** "Only 'Open source', below the line."
- **Why:** the link is pulled up by 14 px, and a 44 px height is meant to make up for it. That height comes from `--space-cell-min`, which exists only inside `.p2`. This page has none, so the link is 22 px high and slides over the line. The tap area is half of what it should be, too.
- **Why major:** the table and `docs/OPEN-ITEMS.md` both say this finding is closed. The part that is left has no row and no word. The new test reads the style rule only, so it can not see it.
- **Smallest fix:** add to `ask.css`: `.c-ask-sources { --space-cell-min: 44px; }`
- **Tried:** yes, in the browser at all three widths. The overlap is 0 px and the tap area is 44 px high.
- **On main too:** yes.

## Minors

| # | Where | Trigger and what is seen | Smallest fix | Tried | Main too |
| --- | --- | --- | --- | --- | --- |
| 1 | `src/consumer/plus/Plus.tsx:150` | A member on `/plus/not-open` while their plan is slow to load: "I'm interested" stays off, with a spinner. With no answer at all it was still off after 40 seconds. If the load fails, the button comes on, as it should. On main it could be used at once. | Offer the button after 3 seconds. The server keeps the first date, so a second tap does no harm. | yes; the 24 tests of the plan pages pass, one new one among them | no |
| 2 | `src/consumer/plus/Plus.tsx:249` | A visitor at the daily limit, 320 wide: "Create a free account for more asks" runs 35 px off the screen and the page scrolls sideways. It can still be tapped. | Let the words wrap (`whiteSpace: "normal"`). | yes, 0 px over | yes |
| 3 | `app/(consumer)/save-link/SaveLink.tsx:145` | "Search again" by keyboard: the button goes away when pressed, and the focus falls back to the page. | Keep the notice until the new answer is in, or move the focus to the place name. | no | no, the button is new |
| 4 | `app/(consumer)/get-the-app/page.tsx:5`; `app/(consumer)/seen/_components/SeenPages.tsx:373` | The top bar says "About the app". The page it opens is still named "Get the app" in the browser tab and in shared links, and a web guest on a friend's page still gets a button "Get the app to follow friends". There is no app yet. | The same words as the top bar; an older test holds the tab name. | no | yes |
| 5 | `src/consumer/plus/Plus.tsx:150` | A signed-in web guest on `/plus/not-open` gets the button. A tap says "Get the app to do this." The hand-over names this, but it has no row. | Show the button to members only. | seen, fix not tried | yes |
| 6 | `src/consumer/session/SignIn.tsx` (terms and privacy links) | m16 is closed: number and tick stay, seen in the browser. No test holds it, so it can come back unseen. The hand-over says so, but it has no row. | One test for the new tab on both links. | no | yes |
| 7 | `test/ask-signed-in.test.tsx:176` | "renews an old sign-in first, then asks once with the new one" is red now and then. It waits a fixed number of steps for something loaded on first use. | Wait for the Ask itself, not for a number of steps. | no | yes, 1 of 8 runs on main |

## 1. The table, finding by finding

"Browser" is a real browser with made-up answers. "Test" is a test I ran. "Code" is read only.

| # | Hand-over says | Found | How |
| --- | --- | --- | --- |
| M1, M2 | not in the table | both closed on main (`10a5d54ed`, `cb6a32059`), so nothing is lost; a line in the table would have helped | code |
| m1 | mended | right, "About the app" at 1440, fits; see minor 4 | browser |
| m2 | mended | right, says the search failed, and "No match" only when nothing was found | browser, test |
| m3 | mended | right, "Street food · Made Up North"; the kind alone when there is no area | browser, test |
| m4 | mended | right, agrees with R3 in the feature list | browser, test |
| m5 | mended | right, tag and meaning together above the prices; two lines at 320, never a bar | browser, test |
| m6 | mended | right, the link leads to sign-in and carries the way back, also into "Create account" | browser |
| m7 | mended | right, also after a tap and Back; see minors 1 and 5 | browser, test |
| m8 | mended | right | browser, test |
| m9 | mended | right, 2 became 3 on return, no reads while hidden, a failed read keeps the count | browser, test |
| m10 | mended | **half**, see major 1 | browser |
| m11 | closed already | right, the whole sentence at 320, 393 and 1440, light and dark, also with two warnings; "tree nuts" | browser, test |
| m12 | closed already | right, the offer is gone from the code | test, code |
| m13 | mended | right, the limit once, no "nothing matches", no "Back to my plan" for a visitor; see minor 2 | browser, test |
| m14 | closed already | right, "over your budget" | test |
| m15 | open, row | still so, row right | browser |
| m16 | closed already | right; see minor 6 | browser |
| m17 | open, row | still so, row right | code |
| m18 | open, row | still so, row right | code |
| m19 | open, row | still so, row right | code |
| m20 | open, row | still so, row right | code |
| m21 | closed already | right, Terms is in the foot of the page, also on a phone | browser, test |

The counts in the hand-over add up (5, 11, 5). No row is lost, apart from what is left of m10.

## 2. Each change

- Every change does what the hand-over says. I found nothing in the diff that it does not name.
- 13 screens at 320, 393 and 1440, light and dark, branch and main. The only thing past the edge is minor 2. The sign-in page was looked at in this set at 1440 only.
- Screen reader words: the source link reads "Open source (Plansy listing, opens in a new tab)". Each place row reads name, kind and area. The failed search is read out as an alert. The limit panel is named "What still works". The waiting button keeps its name.

## 3. Changed words

All are plain and true. "Group is meant for the person who organises. It can't be chosen yet." agrees with the feature list; the owner is asked about it in the hand-over.

## 4. Tests

- New tests against main's code: all 14 red.
- Older tests: no test file is edited. Six saved-markup files changed, each only by the words and layout named in the hand-over. `plus-not-open.html` now holds the waiting button; a new test holds that it is offered afterwards. None is weaker.
- The one weak new test is `ask/source-words.test.tsx`: it reads the style file and can not see where the words land (major 1).

Tests: fail (one unsteady older test, red on main as well; not caused by this branch)

The whole website app, once, alone, with nothing beside it but the reading of files:

- ` Test Files  1 failed | 236 passed (237)`
- `      Tests  1 failed | 3131 passed (3132)`
- The red one is minor 7. That file alone, 8 times on each side: branch 8 of 8 green, main 7 of 8 green, the same test red.

The size check does not start after a red test, so it was run right after, alone:

- `First screens: 67 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.7 KB.`

New tests on main's code:

- ` Test Files  5 failed (5)`
- `      Tests  14 failed (14)`

The tests behind "closed already" in `services/agents` (`test/ask-words.test.ts` and `test/finder`):

- ` Test Files  7 passed (7)`
- `      Tests  336 passed (336)`

One earlier start of the whole app does not count: the shared packages were not built yet, so most files could not load. That was my set-up, not the code.

Not checked:

- A real phone, a real screen reader, and text at 200%.
- A real server and database: every answer in the browser was made up. m17 to m20 were read in the code only.
- A whole sign-in with a code, back to `/plus/not-open`: the link and the form were seen, not the last step.
- m9 with two real tabs: the browser's signal for "looked at again" was sent by hand.
- Types and lint: not run again. The hand-over says both are clean.
- The merge with other branches that wait to land.

Verdict: may it land: **no**, not yet. Put in the one line for major 1 and look at a card in the browser. Minor 1 is worth taking along. The rest can land with the rows below.

## Ready rows for docs/OPEN-ITEMS.md

If major 1 is fixed in this branch, leave its row out. The same goes for minor 1.

```
| pxwalk2 round 1, major 1 (pwalk2, minor 10) | apps/web/app/(consumer)/ask/ask.css; packages/ui-web/src/explore/ExploreParts.tsx:19 | On Ask cards "Open source" is drawn over the line "Found on ...", 8 px at every width, and its tap area is 22 px high. Fix: `.c-ask-sources { --space-cell-min: 44px; }` (tried). | major |
| pxwalk2 round 1, minor 1 | apps/web/src/consumer/plus/Plus.tsx:150 | "I'm interested" on the page "Payment is not open yet" stays off while the plan has no answer. Fix: offer it after 3 seconds (tried). | minor |
| pxwalk2 round 1, minor 2 | apps/web/src/consumer/plus/Plus.tsx:249 | At 320 wide the account button at the daily limit runs 35 px off the screen. Fix: let its words wrap (tried). | minor |
| pxwalk2 round 1, minor 3 | apps/web/app/(consumer)/save-link/SaveLink.tsx:145 | "Search again" by keyboard loses the focus. Fix: keep the notice until the answer is in, or move the focus to the place name. | minor |
| pxwalk2 round 1, minor 4 | apps/web/app/(consumer)/get-the-app/page.tsx:5; apps/web/app/(consumer)/seen/_components/SeenPages.tsx:373 | The tab name of the page about the app, and a button for web guests, still say "Get the app". There is none yet. | minor |
| pxwalk2 round 1, minor 5 | apps/web/src/consumer/plus/Plus.tsx:150 | A signed-in web guest is offered "I'm interested", and the server then refuses it. Fix: members only. | minor |
| pxwalk2 round 1, minor 6 (pwalk2, minor 16) | apps/web/src/consumer/session/SignIn.tsx | No test holds that the terms and privacy links on the sign-in form open a new tab, which is what keeps the form filled. | minor |
| pxwalk2 round 1, minor 7 | apps/web/test/ask-signed-in.test.tsx:176 | The test "renews an old sign-in first" is red now and then, on main too. Fix: wait for the Ask, not for a number of steps. | minor |
```

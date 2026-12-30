# pxwalk2, check, round 2 of 2

Reviewed commit: `ec4be8936` (branch `origin/claude/pxwalk2-fix-3pha5b`), against `f069ee9d9` and `origin/main` at `31dbdfcc9`

Blockers: 0
Majors: 0
Minors: 2 (one from this repair, one that main has too)

The major and all seven minors of round 1 are closed. Nothing is worse than on main.
Paths are under `apps/web/` unless they start with another folder.

## 1. Round 1, each by its own trigger

"Browser" is a production build in a real browser with made-up answers.

| Round 1 | Trigger used | Found | How |
| --- | --- | --- | --- |
| Major 1, "Open source" over the source line | `/ask` with five cards: one source, two sources, a long source name, an event, a find from the web; 320, 393 and 1440, light and dark | **Closed.** 0 px of overlap on all 36 links. With the new style line switched off, the same measure gives 8 px on all 36. The link's box is 44 px high, it was 22. | browser, looked at and measured |
| Minor 1, "I'm interested" stays off | member, the plan never answers | Closed. The button is on after 3 seconds, one tap is sent, and the plan page opens. If the plan answers late and says "noted", the page then says so. If the plan fails, the button is on at once. | browser, test |
| Minor 2, account button off the screen | visitor at the daily limit, 320, 393 and 1440, light and dark | Closed. The words take two rows at 320; nothing scrolls sideways. | browser, test |
| Minor 3, "Search again" loses the focus | keyboard, the second search works; and the second search fails again | Closed. The focus is on the place name both times. | browser, test |
| Minor 4, "Get the app" | tab name, shared-link name, invite page as a web guest | Closed. All say "About the app". See minor 1 below. | browser, test |
| Minor 5, web guest is offered "I'm interested" | web guest on `/plus/not-open` | Closed. No button, and no sentence that offers one. | browser, test |
| Minor 6, no test for the new tab | both links without the new tab | Closed. The test is red then. In the browser the terms open in a new tab and the typed number stays. | browser, test |
| Minor 7, unsteady test | 20 runs | Closed. 20 of 20 green, with four running side by side, which is harder on it than one at a time. | test |

## 2. Did the repair break or open anything?

- The merge with main was clean apart from `docs/OPEN-ITEMS.md`, where both sides are kept.
- The new height does not take taps from the buttons under the source line, nor from the link next to it.
- The hand-over says the tap height is 44 px. That is the box. Because neighbours lie on top of its edges, 39 px of it takes a tap, and 31 px on the first of two sources. Better than the 22 px before; not a finding.
- The hand-over read the Explore card in the code only. Looked at here in a browser, all three widths, light and dark: the link sits below the line, 44 px. No other place has the fault.
- One small thing was opened: minor 1.

## 3. Changed words

"About the app" is plain and true in all three places. `/plus/not-open` now tells a web guest only what is so. On the invite page the new words are true, but they no longer say what the old ones did (minor 1).

## Findings

### Minor 1. A web guest on an invite page is not told why they can not follow

- **Where:** `app/(consumer)/seen/_components/SeenPages.tsx:373`
- **Trigger:** signed in as a web guest, open a friend's invite link.
- **Sees:** "(name) invited you to Plansy" and one button, "About the app". Nothing says that a guest account can not follow, and the page behind the button does not mention following. The old button said "Get the app to follow friends": it gave the reason, but there is no app.
- **Smallest fix:** one line above the button: "You can't follow friends from a guest account."
- **Tried:** the trigger yes, the fix no.
- **Main too:** in part. Main gives a reason, with an app that is not there. Not worse than main.

### Minor 2. The server still tells web guests to get the app

- **Where:** `apps/api/src/lib/http.ts:116`, and the same words in eight more places under `apps/api/src/modules` (search for "Get the app to")
- **Trigger:** a web guest does something that is for members only.
- **Sees:** "Get the app to do this. Web guests can join and vote in Plans." There is no app yet.
- **Smallest fix:** "This needs a full account. Web guests can join and vote in Plans."
- **Tried:** no, read in the code. Round 1 saw these words on the page of its minor 5, which no longer leads to them.
- **Main too:** yes. This work does not touch it. It had no row.

## 4. Tests

Tests: pass

The whole website app with the size check, once, with nothing beside it:

- ` Test Files  239 passed (239)`
- `      Tests  3141 passed (3141)`
- `First screens: 67 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.7 KB.`

New and changed tests with the five source files put back, and the new tab taken out of `SignIn.tsx`. All that should be red are red; the counts are those of the hand-over:

- ` Test Files  7 failed (7)`
- `      Tests  10 failed | 71 passed (81)`

The new browser test (`src/consumer/e2e/specs/ask-source-link.spec.ts`), with a short-lived settings file and no API or database:

- with the repair: `1 passed (3.2s)`
- without it: `1 failed` (tap height 22, expected 44)

`test/ask-signed-in.test.tsx`, 20 runs: 20 times `      Tests  27 passed (27)`, 20 times exit 0.

Types (`tsc --noEmit`) and lint (`eslint .`) on the website app: both exit 0.

Older tests, none weaker:

- `plus.test.tsx` and `plus-truth.test.tsx`: the made-up person is now a member, as in a real session.
- `brand-assets.test.ts`: holds the new tab name as firmly as the old one.
- `ask-signed-in.test.tsx`: waits for the answer, then checks the same as before: one Ask, with the new sign-in.
- `tilly-limit-visitor.html`: only the two style words of round 1's minor 2.

Not checked:

- A real phone, a real screen reader, text at 200%. On a phone, "Search again" by touch now puts the cursor in the place name, so the keyboard may open; not seen.
- A real server and database: every answer in the browser was made up.
- The browser test under its own settings, which start an API and a database.
- The staff console part of the difference to `f069ee9d9`. It came in with main and has its own checks.
- The merge with other branches that wait to land.

Verdict: may it land: **yes**.

For the landing: land it as one commit with a message of its own. The message of the merge commit `3d6c4aa25` carries branch names that the repository's rule 8 does not allow; the hand-over says so too.

## Ready rows for docs/OPEN-ITEMS.md

The branch already adds one row (the account page of a web guest). Add these two:

```
| pxwalk2 round 2, minor 1 | apps/web/app/(consumer)/seen/_components/SeenPages.tsx:373 | A web guest who opens a friend's invite link sees only "About the app". Nothing says that a guest account can not follow. Fix: one line above the button, "You can't follow friends from a guest account." | minor |
| pxwalk2 round 2, minor 2 (main too) | apps/api/src/lib/http.ts:116; eight more places under apps/api/src/modules | The server tells a web guest "Get the app to do this." There is no app yet. Fix: "This needs a full account." | minor |
```

# pm2: four-week content calendar, invite message and test-group guide (rows PM2 and PM7, drafts)

Status: finished. Drafts wait for Nilay. Nothing filmed, posted or sent. No accounts made, nothing paid, no deploys.

**Run as:** effort high. Model: the one named on the brief's Model line (model names are not written into repo files). No helpers or sub-sessions.

## What changed

- `docs/marketing/CONTENT-CALENDAR-2026-12-22.md`: four weeks, one theme a week; what, where, when and why for each post; captions for the 12 picture posts; scripts with shot lists for the 8 short videos and the main video; screen and proof for all 21; Nilay's choices; what changes if he picks otherwise.
- `docs/marketing/TEST-GUIDE-2026-12-22.md`: one A4 page for testers.
- `docs/marketing/TEST-INVITE-2026-12-22.md`: the invite message, a forward message, Nilay's choices, and what must be true before it is sent.
- This hand-over. `STATUS.md` and all code are untouched.

## Line for STATUS.md

> **22 Dec 2026: pm2, content calendar and test-group invite (rows PM2, PM7), drafts.** In `docs/marketing/`: a four-week calendar (12 picture posts, 8 short-video scripts, the main-video script), the invite message and a one-page tester guide. Nothing filmed, posted or sent. Waits for Nilay's choices (empty boxes). Before any invite goes out: PF11, PF12, PF24, PT1 to PT4 and PM8.

## Tests

No code changed, so lint, typecheck, tests and database tests were not run. No GitHub Actions were run. Checks on the documents (throwaway scripts, not committed):

```
posts: 21 missing: [] extra: []
proof quotes on origin/main: 75 found, 0 problems
video seconds match titles, no gaps: M 52, V1 20, V2 22, V3 18, V4 18, V5 20, V6 18, V7 18, V8 22
captions: 21 banned words in captions and on-screen words: []
A4 pages for the tester guide: 1
empty boxes: calendar 19, guide 5, invite 13
no vendor names in docs/marketing; no phone numbers
```

"Proof quotes" means the quoted words exist in the named file. It does not mean the screen was seen running.

## Done when

| Line | Met? |
| --- | --- |
| Four-week calendar, one theme a week | Yes |
| What, where, when and why for each post | Yes, all 21 |
| Captions for the 12 picture posts | Yes (the videos have captions too) |
| Scripts with shot lists for the 8 short videos and the main video | Yes |
| Every post names its screen and its proof | Yes, all 21 |
| Invite message | Yes, draft |
| One-page guide: what to try, what is made up, report a problem, leave and delete data | Yes. Two of its promises need work first, see below |
| An empty box marks each thing only Nilay can decide | Yes |
| Follows the message guide's recommendations and lists what changes otherwise | Yes, calendar and invite |
| No Tilly, booking by us, events, trends, prices or launch dates | Yes in posts, captions, invite and guide. Internal filming rules and choice tables name them to keep them out |
| Sent to Nilay (row PM7 in the plan) | No. This session sends nothing |

## Found while checking (for the build and for PM8)

1. **The web booking page is not linked.** `/plans/[planId]/booking` exists but no web screen links to it. It is left out of the posts and the tester steps.
2. **Link-only testers cannot delete their data on any screen.** The API has a remove-guest route for organisers, with no button. The guide promises removal by hand: someone must be named, and the step tried once, before the invite goes out.
3. **"Report a problem" sends nothing.** On the web it says "Reports from the web open soon". The guide says so.
4. **Testers will see Tilly** (the "Ask Tilly" panel on the guest page, the button on app screens) although the guide does not mention it. With no model key on staging, check what it answers before PT6.
5. **Vote totals differ by screen.** The app shows them from 3 voters. The guest page shows them once that guest has voted (`apps/api/src/modules/guests/routes.ts`). The message guide says "from 3 voters". The captions only say "totals, not names".
6. **Deletion wording differs.** The web screen deletes "plans you alone are in"; the draft privacy notice says "plans you organised". For PT2.

## Known limits

- Nothing was run on a phone, a browser or the test site. Screens were read from code on `main` as of `94c1f241`. `main` gained one commit during the session (Plus and M-Pesa documents); no claim changes.
- The message guide (branch of row PL13) and `plan/24` (`mac/plansy-finish-plan`) are not on `main` and are not approved.
- The made-up place names were checked with one quick web search each. PM8 should check again. One earlier idea matched real venues and was dropped.
- Swahili and Sheng lines are from the message guide and are not checked by a native speaker.
- Posting days and times are guesses.
- The booking shots need a test place with a number on it that is never tapped.

## What is left

- Nilay: fill the boxes and approve.
- PM8: someone who made none of this checks every claim in the finished app.
- Filming (PM3 to PM5) after the premium-feel work.
- Before the invite: the table in the invite file.
- Orchestrator: the branch assigned to this session has the AI vendor's name in it, which `CLAUDE.md` (decision 146) does not allow. I pushed only to it, as instructed. Land the commits without that name (fast-forward or cherry-pick, no merge commit that quotes it).

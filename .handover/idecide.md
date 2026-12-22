# idecide: hand-over

Status: finished

Task: "I decide" (web, API and link preview). 22 Dec 2026.
Ran as: model opus, effort medium.
Plan: `plan/25-i-decide-2026-12-22.md`.

## Founder said

Nothing typed in this session.

## What changed

- **API and contracts.** An I decide plan is a group-loop plan (simple mode, one place) with a marker in `settings`. New routes: `POST /plans/i-decide`, `/plans/:id/i-decide/on`, `/time`, `/suggestions/:id/take`, and `POST /guest/plans/:code/suggest`. No database change.
- **Web, organiser.** "Ask the group" on the place page, the event page and New plan; the ask screen (`/plans/ask`); the plan page with answers, suggestions and "It's on"; the send sheet, which opens by itself with the message written.
- **Web, guest.** `/p/<code>` with Yes, No and Suggest, no account. Each update has its own address, `/p/<code>/u/<version>`, with its own picture.
- **Preview picture.** Six drawings made by code (`apps/web/public/i-decide/`). Six examples in `design/i-decide-2026-12-22/`, 30 to 43 KB each.
- **Switch.** `I_DECIDE` = `on` or `off`. Not set: on for local, test and staging, off for production.

## Tests run

Turbo does not start in this container ("Exec format error"), so each package was run by itself.

- API, whole suite in three parts: `Tests 411 passed | 1 expected fail (412)`, `Tests 439 passed | 9 expected fail (448)`, `Tests 536 passed (536)`. Types and lint clean.
- Web: `Tests 1353 passed (1353)` and, for the plan screens, `Tests 453 passed (453)`. Types, lint and production build clean.
- Contracts: `Tests 291 passed (291)`. Huddle engine: `Tests 236 passed (236)`. Types and lint clean.
- Phone app (not changed, but it reads the contracts): `Tests 1698 passed | 2 skipped (1700)`. Types clean.
- Browser walk of the whole flow on the real API (`apps/web/app/(guest)/_e2e/i-decide.e2e.ts`): `4 passed (40.6s)`.
- Guest page on the real API (`guest-real.e2e.ts`): `20 passed (27.9s)`.
- Guest page on the mock: `42 passed`, `2 failed`. See below.

**Failing before this work too** (checked on a copy of the code from before it; not changed here):
- `guest-v2.spec.ts:108`, a locked plan, at both sizes.
- `f03-place-page.spec.ts:67`, an event with no "Get tickets" link. The other four tests in that file pass.
- `f04-group-plan.spec.ts` stops at sign-in: it looks for "Phone number", the page says "Mobile number". So the ordinary voting plan was **not** walked in a browser; its screens are covered by the 453 view tests.
- Page weight (`weight.spec.ts`) is over budget on several pages. Place page side by side: 471 KB before, 460 KB now, budget 450.
- First screen of `/plans/new`: 300.5 KB before, 303.4 KB now, budget 300. **This work adds 2.9 KB.** The guest page is 295.0 KB and the ask screen 297.2 KB.

## Done when, line by line

- An organiser and three guests finish the flow on made-up data, at phone and laptop size, light and dark: **done** (the browser walk, 390 and 1440 wide).
- The preview picture is committed for six examples, including a very long name: **done**.
- Every sentence on screen is true: **done**. Every screen's text was read against what the code does; tests also refuse any wording that says Plansy posts, sends or shares to the group.

## Known limits

- The preview was checked as a file and at small size, **not inside WhatsApp itself**.
- The link opens the web page, not the app, until the phone task adds the app-link files.
- A suggestion is a time or a listed place. A guest cannot type their own words, because no guest words are stored today.
- The organiser gets no push when a suggestion comes in. Guests without an account get no push; they see changes on the page.
- 20 people can join from one link per hour, and a plan holds 40. A bigger group could meet the hourly limit.
- Turning the switch on or off can take 10 minutes to show on place and event pages.
- The ask screen's "Today" and "Tomorrow" follow Nairobi's date. The API uses the plan's own city. Fix before a second city.
- In the phone app, such a plan shows as a plain one-place plan for now.

## For Nilay to decide

1. Should guests be able to type a suggestion in their own words? It means storing words from people with no account.
2. Is 20 joins per hour enough for large WhatsApp groups?

## What is left

- **Landing.** Main has moved on by 8 commits (to `5e35bd56`). The only clash is `STATUS.md`, where both sides added a section at the top: keep both. All code merges by itself. The tests above ran on this branch, not on the merged code.
- Review, then the phone app (part 2 in the plan).
- A real send in WhatsApp from staging, to see the picture in a chat.

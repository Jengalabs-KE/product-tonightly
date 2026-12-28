# B17: Takes, Seen, profile, Activity, settings and privacy (mobile)

Status, 30 Nov 2026: built and tested on `oracle/tonightly-m-me`. Most screens call routes other
workstreams have built but not mounted yet (B30 Takes, B24 notifications) or that are proposed here
(Seen feed, uploads, voice drafts, data rights, blocks). Until each one is served, its part of the
screen says "… opens soon" and the rest works. The user-facing name is **Plansy**.

## What a person can do

| Area | Screens | Folder |
| --- | --- | --- |
| Write a Take | Stars in half steps, tags (plus your own), four details by venue type (collapsed), a few words with prompts, up to 6 photos (location data removed on the phone), a voice note (hold, or tap to start and stop) whose transcript sits above Tilly's tidied draft (or her version offered beside words you already typed), Tilly's suggested stars offered as a chip and never applied on their own, "I'm here now" Visited check, safety-report mark, edit | `takes/Composer.tsx`, `model.ts`, `inputs.tsx`, `media.ts` |
| A Take | Card, badge by level (Visited, Booked with Plansy, Verified receipt), reactions (friends-only ones for mutual follows), the venue's reply, comments where only the author replies, up and down votes, report, edit, delete, comments off | `takes/TakeView.tsx`, `TakeBlock.tsx`, `Report.tsx` |
| Takes on a place or event | People you follow / Everyone, newest first, Write a Take | `takes/PlaceTakes.tsx` |
| Seen | Friends' Takes and shared visits; "people with your taste" when you follow nobody | `seen/Feed.tsx` |
| Me | Name, numbers, Seen and Crews, tabs Takes / Spots / Lists / About; someone's profile with Follow, Report and Block; followers and following; Crews with members and "Start a plan" | `me/Profile.tsx`, `me/People.tsx` |
| Activity | Notifications grouped Today / This week / Earlier, unread dots, Mark all read; notices of anything our team hid or removed, with one appeal | `activity/index.tsx` |
| Settings | Name and profile, interests, notifications per type and quiet hours, language, low-data mode, who sees what, permissions (one-tap withdrawal), allergies diet and faith (edit or delete all), blocked people, signed-in phones, download my data, delete my account, sign out | `settings/` |

## Where the screens live today

The router (`apps/mobile/app/`) is B12's. B17 has four routes: the Me and Activity tabs, `/seen` and
`/settings`. Every other B17 screen is a page of those two, picked by a query parameter, and every
link is built in `me/nav.ts`, so moving to proper routes later is a change to that one file:

| Screen | Today | Asked of B12 |
| --- | --- | --- |
| A Take | `/seen?view=take&id=…` | `app/take/[id].tsx` → `TakeScreen` |
| Write a Take | `/seen?view=write&kind=place&id=…&name=…&plan=…&edit=…` | `app/take/new.tsx` → `NewTakeScreen` |
| Takes on a place | `/seen?view=takes&kind=place&id=…` | `app/takes.tsx` → `PlaceTakesScreen` |
| Someone's profile | `/seen?view=user&id=…` | `app/user/[id].tsx` → `UserScreen` |
| Crews, people | `/seen?view=crews`, `/seen?view=people&list=…` | `app/crews.tsx`, `app/people.tsx` |
| A settings page | `/settings?page=…` | `app/settings/[page].tsx` → `SettingsScreen` |
| "How was it?" from a Plan | `/plan/<id>/take` (B12's route, already there): opens the composer on the place or event the Plan chose | — |

Other workstreams link here with `nav` from `src/features/me/nav.ts`: B13's place and event pages
(`nav.write`, `nav.takes`), B16's "How was it?" after the night (`nav.write(target, { planId })`).

## Routes and who serves them

`me/data/routes.ts` lists every route B17 calls beyond `packages/contracts`; `me/data/caller.ts` calls
them with the shell's session and device ID. Shapes are imported as types from their owners
(`me/data/types.ts`), so a change there is a type error here; `__tests__/rules.test.ts` checks
method, path and access against B30's and B24's real contracts.

| Routes | Owner | State |
| --- | --- | --- |
| Takes, criteria, tags, location check, reactions, comments, reports, notices and appeals | B30 | Built, not mounted (B09 request 1 of B30) |
| Notification settings, Activity, opened | B24 | Built, not in `routes` (B24's request to B09) |
| `GET /me/seen` | B09 over B25's Friends feed | Proposed (shape in `types.ts`) |
| `POST /me/uploads` | B09 | Proposed (B20's upload shape) |
| `POST /takes/drafts` | B28 | Proposed |
| `GET`, `POST`, `DELETE /me/account-deletion`, `GET /me/data-export` | B37 | Built (API privacy module) |
| `GET /me/blocks`, `GET`, `PUT` and `DELETE /users/:id/block` | API blocks module | Built. `GET /users/:id/block` lists your own plans and crews they would leave, for the block sheet |

## Privacy rules the code keeps

- Every consent B17 asks shows the exact words of `docs/legal/07` (with Plansy for the old name),
  Yes and No look the same, our ask comes before the phone's pop-up, and No never triggers the pop-up:
  C-MIC at the first voice note, C-LOC at the first Visited check (first use, founder decision).
- Withdrawing is one tap in Settings › Permissions and records a "no" against the words agreed to.
  Delete all food details withdraws C-SEN, which clears them at once (B09).
- Photos are re-drawn as a new JPEG on the phone before upload, so location and camera data never leave it.
- The phone keeps no Takes, comments or location; low-data mode is the only new thing it stores.
  A voice recording is deleted from the phone as soon as it is sent or dropped (C-MIC), and picked
  or re-drawn photo copies when the composer closes (`takes/media.ts` `discard`, cache folder only).
- Deleting the account signs out at once and wipes what the phone kept; the Takes stay as
  "Former user" only if the person chose that.

## Run it and see it

```bash
TEST_DB_NAME=tonightly_b17 bash apps/api/scripts/test-db.sh                       # own database
WEB_TEST_DB=tonightly_b17 npx tsx apps/web/src/consumer/e2e/setup/build-db.ts      # made-up places and events (from apps/web)
cd apps/mobile
EXPO_PUBLIC_TAKES_PHOTO_BASE=/__dev/files pnpm build:web
node --import ../api/node_modules/tsx/dist/esm/index.mjs src/features/me/dev/preview-b17.mjs   # http://127.0.0.1:5186
NODE_PATH=../../node_modules node src/features/me/dev/walk-b17.mjs <outDir>                    # 48 screenshots, light and dark
```

`dev/preview-b17.mjs` runs the real API with B30's Takes mounted, B24's real functions behind its
routes, and dev stand-ins for the proposed routes. `dev/seed.ts` gives a signed-up account made-up
friends (from `packages/fixtures`), Takes, comments, saves, a Crew, Activity and a notice. The walk
signs up, seeds, visits every screen and ends by deleting the account (signed out, API answers 401).

## Checks

```bash
pnpm --filter @tonightly/mobile lint && pnpm --filter @tonightly/mobile typecheck
pnpm --filter @tonightly/mobile test                                    # B17: 82 of 154
MOBILE_IT_DB=tonightly_b17_it pnpm --filter @tonightly/mobile test:api  # B17: 2 of 5, real API
```

## Look (plskin-b2)

Me, People, settings, Takes, Seen, Activity and onboarding draw with kit v2 (prototype v2, light and dark).
`kit.tsx` is their one import: kit v2 and the shell's parts under the names these screens already use
(`Button` with `variant`, `Chip`, `Toggle`, `Sheet`...). It writes no colour, type size or radius of its own.
`ui.tsx` holds the page parts (header, grouped section, row). `__tests__/reskin.test.tsx` (and the
onboarding one) snapshot every screen in both themes, check 44-point tap targets, and scan these folders
for hand-written colours, type, radius and spacing.

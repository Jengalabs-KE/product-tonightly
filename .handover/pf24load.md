# pf24load: made-up venues for the friends' test

Status: finished (code and tests only; nothing is loaded anywhere)
Model and effort I ran as: the Sonnet tier the brief set (exact identifier left out of this pushed file, per the repo session rule), effort high

## Read before the friends' test

- **On the web, testers will not see a venue's scripted answer.** The web has no Tilly booking screen. The phone app has one only in a build with `EXPO_PUBLIC_TILLY_BOOKING=1`. On the web, a made-up venue has no number, so "Ask ... yourself" shows no message or call button, and the phone's "Book" sheet says there is no way to book it.
- **The branch name breaks decision 146.** I pushed only to the branch I was given. Please land this work under a clean name, or cherry-pick it.

## What changed

- `apps/api/src/modules/bookings/agent/made-up-venues.ts` (new): the 12, loading and taking away.
- `apps/api/src/made-up-venues.ts` (new): the command and the target check.
- `apps/api/scripts/entries.mjs`: one line, so the build makes `apps/api/dist/made-up-venues.js`.
- `apps/api/test/integration/pf24load-made-up-venues.test.ts` (new): 16 tests.
- `docs/ops/MADE-UP-VENUES.md` (new) and `STATUS.md`.

No migration. No web or phone code. It reuses the pb5 demo-venue list and scripts, the "(demo)" name and "Made-up venue" badge, and the tester-code venue guard.

## Commands

The setting `MADE_UP_VENUES_TARGET` has no default. It is `<where>/<database>` and must match the database in `DATABASE_URL`.

Test site, from the repository folder on the server, after deploying a version that has this work. Read `<host>` and `<database>` from the `DATABASE_URL` line of the settings file:

```bash
dc() { docker compose --env-file infra/staging/.env.staging -f infra/staging/compose.yaml --project-directory infra/staging "$@"; }
# load
dc exec -e MADE_UP_VENUES_TARGET='<host>/<database>' api node apps/api/dist/made-up-venues.js load
# take away
dc exec -e MADE_UP_VENUES_TARGET='<host>/<database>' api node apps/api/dist/made-up-venues.js remove
```

A hosted Supabase project uses `<project reference>/<database>`, with `TONIGHTLY_ENV=staging`.

Your own computer:

```bash
pnpm --filter "@tonightly/api..." build
DATABASE_URL='<local database URL>' MADE_UP_VENUES_TARGET='local/<database>' node apps/api/dist/made-up-venues.js load
DATABASE_URL='<local database URL>' MADE_UP_VENUES_TARGET='local/<database>' node apps/api/dist/made-up-venues.js remove
```

## What happens to bookings on take-away

- A confirmed table stays on record. The plan still shows it, with "(demo)" in the name.
- A request to Tilly that isn't confirmed (waiting, unanswered, failed or draft) is withdrawn, and no scripted answer arrives after.
- A table the organiser asked for themselves, with no answer recorded, is withdrawn. The plan goes back to "decided".
- An open desk request is dropped.
- Finished bookings are not touched.
- A venue that a plan, booking, save or Take points at is hidden and taken off the booking list, not deleted. Loading again brings it back.

## Tests run

Only the new file and its neighbours, on a local throw-away database built from the 158 migrations. The full suite was not run.

`npx vitest run pf24load pt4-venue-guard pb5-tilly-booking test/venue-guard.test.ts fix1-wire consent-cleanup` (in `apps/api`):

```
 Test Files  6 passed (6)
      Tests  130 passed (130)
```

The new file alone:

```
 Test Files  1 passed (1)
      Tests  16 passed (16)
```

Type check (`tsc --noEmit`, apps/api): exit 0. Lint on the changed files: exit 0.

By hand on a local database: the built command loaded 12, added 0 the second time, deleted 12, deleted 0 the second time, and refused with no target and with `TONIGHTLY_ENV=production`.

No migration changed, so no database (pgTAP) tests. No web or phone files changed, so no web or phone tests.

## Done when

| Asked | State |
| --- | --- |
| One command loads 12: 3 each in Westlands, Kilimani, Karen, CBD | Done, tested |
| 7 say yes at once; 5 cover the other answers once each | Done, tested. There are exactly five others: offers a later time, full, asks the name, unclear, never answers. "Yes" arrives from the program in under a minute, not in the same second |
| "Made up" label wherever the name shows | Done. The name ends "(demo)", so it travels with it. Tested in the API: place page, search, Tilly's list, booking, plan link and the "It's on" message. Web and phone screens were not walked |
| None on a real venue's spot, checked at load time | Done, tested: nothing else within 30 metres, checked on every run |
| No real name, number or picture; maps stay on | Done, tested: invented names, refused if the database already has one; no contacts or photos; each has a spot on the map |
| Refuses unless the target is local or the test site, named by the person | Done, tested. No default. No project name, address, key or account in the repository. A real test-site or hosted connection was not tried |
| Takes away exactly its own 12, also after bookings | Done, tested. See the section above |
| Running twice adds nothing | Done, tested |
| Answers come from the program; nothing is sent | Done, tested: no SMS and no message body to a venue |
| Code and tests only | Done. I loaded and removed the 12 once on this session's own empty local database, nowhere else |

## Known limits

- Tilly sends only from 09:00 to 21:00 Nairobi. Outside those hours the answers wait.
- The target check trusts where the connection points. A tunnel on this computer counts as `local`. A production database on the same computer would pass if `TONIGHTLY_ENV` is unset and its name has no "prod" or "live".
- A made-up venue that staff took down stays down, so a load can leave fewer than 12 live.
- A plan keeps a hidden venue as its pick after take-away.
- The names are invented. They were not checked against every business in the world.
- Small lists show the name with "(demo)" but no badge.
- The brief says the repository is public and the repo rules say private. I treated it as public.

## What is left

- Land the work, deploy it to the test site, then a person runs the load command.
- Decide whether the friends' test needs the venue answers on screen. If so, testers need a phone build with `EXPO_PUBLIC_TILLY_BOOKING=1`.

## Founder said

Nothing.

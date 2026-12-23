# pt5a-p1: weekly summary of how the test groups got on

Status: finished

Model: Sonnet 5.6 (sonnet), effort high.

## Founder said

Nothing.

(At about 04:50 on 23 December the orchestrator asked for a quiet server: let a running test end and
start no new one. My last test run had already ended. I started no test, build or browser run after it.)

## What you get

- A **Weekly summary** page in the admin console (`/weekly`), for ops and the founder. You pick a week
  and see counts. You can download the same counts as a file. It is sent to nobody.
- It shows: plans started, how many reached "It's on" (Simply decide, full vote, I decide and RSVP
  apart), where the others stopped, how long it took, group sizes, people who joined as guests, and
  bookings asked for and confirmed.
- It shows no names, numbers, messages or places.
- It has a marked place for feedback by screen.

## Read this before you use it

- **At the size of the first test, nearly everything will read "fewer than 5".** With 3 or 4 groups
  there is little to see. With 6 plans of which 1 stopped, "reached" and "stopped" both read "held
  back", or the 1 could be worked out. The limit is one number (`SMALL` in
  `apps/api/src/modules/weekly/summary.ts`). Changing it is Nilay's call.
- A small number can never be pinned to one value, but it can sometimes be narrowed (for example to
  "1 or 2").
- **It counts plans, not groups.** A group that starts two plans in a week is counted twice. The page
  says so.
- **It counts every plan of the week, your own try-outs and demo bookings included.** Nothing on a plan
  marks it as a test.
- The console needs `ADMIN_API_URL`, and the API needs `ADMIN_AUTH_URL` and `ADMIN_AUTH_ANON_KEY`.
  Without them the page says why it is empty. I did not check how the test site is set.

## Not recorded today

The page and file show each of these as "not recorded". No tracking was added.

| Number | Event it needs |
| --- | --- |
| The screen a group was on when it stopped | a screen view event from the app and the web pages |
| Invite links opened, by people who did not join too | `link_opened` |
| Plans sent to friends, and time from starting to sending | `plan_shared` |
| Taps a friend made before answering | `taps_to_in` |
| Taps the organiser made in all | `organiser_taps_total` |
| Plans started without an account and never signed in | an event when a plan is first kept on a phone |

`docs/product` names most of these events, but the API does not take or save them today. "Where the
others stopped" is therefore worked out from how far the plan got: no friend answered; no place;
nobody voted or picked; voted but not decided.

## Done when

| The order's words | Proof |
| --- | --- |
| On a made-up week whose right answers were written first, every number matches | The week and answers are commit `0ae741cbf`, before any counting code, and no later commit touched that file. `test/weekly/made-up-week.test.ts` puts the week in a real database and compares every number: 7 of 7 pass. |
| Only a signed-in admin can open it | API (`test/weekly/access.test.ts`): no token, a bad or old token, the app's own sign-in, a member, a curator, a moderator and staff without a second factor are all refused, and no plan is read. Console (`test/unit/weekly.test.tsx`): signed out goes to sign-in, other people are refused, for the page and the file. Run for real on port 5186, signed out: page and file both answered 307 to `/sign-in`. |
| The small-group rule is tested | `test/weekly/rules.test.ts` tries every list of up to four parts of 0 to 9 and finds none where a small number can be worked out from its total. A second made-up week of 4 plans reads "fewer than 5" throughout. |

Not tried: a signed-in visit in a real browser (this run made no login). The signed-in page is tested
with stand-ins.

## Tests (only what the change touches; no full suite, no GitHub Actions)

- API, last run, with the final code: `test/weekly`, `test/admin`, `test/route-table.test.ts`:
  `Test Files 6 passed (6)`, `Tests 58 passed (58)`.
- Console unit tests (`weekly`, `lib`, `trending`, `categories`): `Test Files 4 passed (4)`,
  `Tests 42 passed (42)`.
- Type check and lint, API and console: `Tasks: 7 successful, 7 total`.
- The console tests, type check and lint ran before a last wording change (table headings "Groups" to
  "Plans", one added note, the same word in one console test's sample). Not run again, because of the
  quiet-server hold.
- Not run: `next build`, the console's database tests.

## Base and `main`

- The order says start from `origin/main`; the brief says never merge `main`. This folder began at
  `76cfb9e5c`, behind `main`, and I built there.
- At 04:52 `main` was 16 commits ahead. It changed no file I changed.
- It does change `apps/admin/test/unit/lib.test.ts` and `apps/api/src/app.ts` (other routes added).
  I did not run my change together with them. The screen checks in `main`'s console tests still read
  as true with one more screen.
- "I decide" is only on `main`. The count reads its mark on the plan (`settings.i_decide`), so it needs
  none of that code.
- On a copy of the database with three of `main`'s four new migrations added, the weekly tests passed
  (25 of 25, before the wording change). The fourth (`pf18`) names none of the counted tables.

## Test database

I used my own database (`tonightly_pt5a`) on the local Supabase stack, not `fastsetup`: its plain
Postgres lacks PostGIS and the sign-in tables. It is dropped. No other database was changed.

## Choices I made (say if wrong)

- Only ops and the founder, like the Activity log.
- A week is Monday to Sunday, Nairobi time. A plan belongs to the week it was started in.
- Plans with one place and an RSVP have their own row. Parties are not counted.
- A booking is "asked for" once it has gone to the venue, the desk or the organiser to send. Walk-ins
  and drafts are not.
- "Typical time" is the middle value, shown only for 5 or more plans.
- Group size is everyone on the plan, invited people included.
- A deleted account can take old plans out of past weeks.

## What changed

- API: new `apps/api/src/modules/weekly/`; one new route `GET /admin/weekly-summary` in
  `apps/api/src/modules/admin/`; tests in `apps/api/test/weekly/`.
- Console: `app/(console)/weekly/` (page and file), `src/server/weekly.ts`, `src/contract/weekly.ts`,
  one screen in `src/lib/roles.ts`, `README.md`, one test.

## Left

- pt5: the feedback button and testers' words. The marked places are the comment "pt5: the feedback by
  screen goes here" in the page, and `FEEDBACK_MARK` in `modules/weekly/file.ts`.

## Shared lines for STATUS.md

- pt5a: weekly summary of the test groups in the admin console (`/weekly`, ops and founder), with a
  file to download. Needs `ADMIN_API_URL`. Not recorded today: the screen where a group stopped, link
  opens, shares and taps.

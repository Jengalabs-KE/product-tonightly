# pt5: feedback button for testers

Status: finished

Ran as: the model named in the brief, effort high. No helpers or sub-sessions.

## What changed

**The button (testers only).** Web and phone. It sits bottom left, above the tabs. One question,
"What happened?", and an optional mood (Good, Okay, Not good). Under the box the person reads which
screen and app version will be added. A picture goes only if they pick one, and they see it first.
A tester is someone signed in with a live invite code. Cancel the code and the button goes.

**One store, one form.** Feedback is a row in `public.reports`, the store "Report a problem" uses.
It is marked `app` / `noted`, so it is in no moderation queue and no count of open reports. Report
and feedback now draw the same form fields (`ReportFields`, web and phone).

**The weekly page and file (pt5a's).** Both now show feedback by screen, in the tester's words, with
the day, mood, platform, version and any picture. No names, ids or times. It is sent to nobody.

**Safety.**
- Email addresses, links and long numbers are taken out of the words before saving.
- Pictures: JPEG only, camera and place data removed. None from the plan screen (it holds the chat),
  Ask Tilly, map, people, night or home safe screens.
- The same words and picture from the same screen within 10 minutes are filed once.
- At most 5 in 10 minutes and 20 a day for each person.
- Deleting the account deletes that person's feedback (a database trigger).

**Migration:** `supabase/migrations/20261224000200_pt5_01_feedback.sql`.

Main code: `packages/contracts/src/feedback.ts`, `apps/api/src/modules/feedback/`,
`apps/api/src/modules/weekly/feedback.ts`, `apps/web/src/consumer/feedback/`,
`apps/mobile/src/features/feedback/`, `apps/admin/app/(console)/weekly/page.tsx`.

Shared files touched: contracts `auth.ts` (`Me.tester`), `routes.ts`, `index.ts`; api `app.ts` (a
256 KB body limit for `/feedback` only, 64 KB elsewhere) and `auth/accounts.ts`; web `layout.tsx`,
`next.config.ts`, `PlaceActions.tsx`; mobile `RootLayout.tsx`, `place/sheets.tsx`.

## Tests run

Only the changed files and those beside them. No full suite, no GitHub Actions.

- API, new `test/contract/feedback.test.ts`: `Test Files 1 passed (1)`, `Tests 16 passed (16)`
- API: weekly, admin, route table, tester codes, listings, feedback:
  `Test Files 10 passed (10)`, `Tests 165 passed (165)`
- Database (pgTAP) after a local reset: 001_coverage, 006_data_rights_retention, 012_deletion,
  b30_takes, pf37a_account_deletion and g2_review_fixes all ok. The run line said
  `Files=7, Tests=2104` and FAIL only because I also passed `_fixtures.psql`, which is not a test.
- Admin `test/unit/weekly.test.tsx`: `Test Files 1 passed (1)`, `Tests 9 passed (9)`
- Web, feedback and components: `Test Files 3 passed (3)`, `Tests 14 passed (14)`
- Mobile, shell, place and feedback: three runs in a row gave `Test Files 27 passed (27)`,
  `Tests 320 passed (320)`. The run before them had `1 failed | 26 passed (27)`,
  `Tests 1 failed | 319 passed (320)`. I did not keep the name of the failing test, so I cannot say
  which it was or whether it is one of mine. Treat it as a possible flaky test.
- Type check: contracts, API, web, admin and mobile, no errors. Lint on the changed folders: clean
  after removing two comments that named a rule the repo does not have.
- Web first-screen check: `63 measured, 0 over 300.0 KB; biggest /me at 298.8 KB`
- Browser check, local web and API, made-up number: signed out, no button. Signed in with a code,
  the button showed. Sent with a mood and a picture, got a 201. The stored row had the phone number
  and email replaced.

## Done when

1. **A made-up week gives the right counts:** yes. pt5a's weekly tests still pass, and
   `feedback.test.ts` checks a made-up week's feedback by screen.
2. **A tester's feedback is removed when they delete their account:** yes, tested. Another person's
   feedback stays.
3. **A person who is not a tester sees no button:** yes, tested on web and phone. The API also
   refuses them (403).
4. **Repeated sending is limited:** yes, tested: filed once if repeated, then 5 in 10 minutes and
   20 a day.

## Known limits

- The app does not take the screenshot. The tester takes it with the phone's buttons and picks it.
- No picture on the plan screen, because of its chat. On the web the vote and the result are on that
  same screen, so they get no picture either.
- The server trusts the screen name sent with a picture. A tester can pick any image on another
  screen, including one that shows messages.
- A person can still type someone's name. Code cannot spot names.
- No button on guest link pages (`/p/...`) or venue pages. The web one also shows on the first-name
  step after sign-in; the phone one does not.
- Nobody sees the button unless `TESTER_CODES=on` and they signed in with a code.
- The web "app version" is the build date unless `PLANSY_APP_VERSION` is set at build time.
- Feedback is kept as long as other reports (3 years). The privacy notice should mention it; I did
  not edit it.
- Not checked: a real phone, and the admin page in a browser.

## What is left

- The merge session lands it. `origin/main` moved by three commits while I worked, touching none of
  my files. I did not merge them in.
- Deploy order: migration, then API, then web and console. The phone needs a new build.
- Line for `STATUS.md`: "pt5: testers' feedback button on web and phone (testers only), kept in the
  report store (no queue), shown by screen on the admin Weekly summary page and file. Migration
  20261224000200. Deploy migration, API, then web and console; phone needs a new build."

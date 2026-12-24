# pxpartyoff

Status: finished

Model and effort: the model named in the brief, effort medium.

## The setting

**`PARTIES`**. `on` switches parties on. Empty, or any other value, is off, in every environment. Nothing needs to be set for the friends' test.

- The API, the web app and the website read `PARTIES`.
- A phone build can only carry names that start with `EXPO_PUBLIC_`, so there the same setting is `EXPO_PUBLIC_PARTIES`.
- To bring parties back: set it to `on` in all four, restart the API, its worker and the web app, and build the website and the phone app again.
- The rule is one function, `partiesOn` in `packages/contracts/src/parties-switch.ts`. The website has no workspace packages, so `apps/site/src/lib/parties.ts` repeats that line.

## What changed, with the setting off

| Where | What a person gets |
|---|---|
| Server | All 12 party routes, and any other address under `/parties`, answer 404 "No such endpoint.", signed in or out. Nothing is read or written. |
| Web | `/party/new` and `/party/<code>` are the ordinary "We can't find that page", with a real 404. The page title, link card and picture do not speak of a party. |
| Phone | `/party/new`, `/party/<id>` and `/parties` are the ordinary "We can't find that page." |
| Today and Plans, web and phone (M3) | A party already made is not in the list. Both read the same server list. |
| Activity and Settings | Party notices are not listed, and the "Party reminders" switch is gone. |
| Reminders | None is written. One already waiting is held, not sent. |
| Website | The app privacy page and the organisers page no longer speak of parties you can run or be added to. |
| Tester's pages | The test guide, the test invite and the staff testers page had no words about parties. Nothing to change. In the feedback form, a party address counts as "Another screen". |

Nothing is deleted: no table, row, page or route. There is no migration.

## The blocker and six majors: what touches something outside parties

- **M3, yes, fixed.** `GET /plans` listed parties as plans. It leaves them out while off.
- **M2, yes, fixed while off.** The plan routes take a party's ID, so "Call the plan off" could call a party off with no guest told. While off, a party's ID on any `/plans/<id>` route answers 404 "No such Plan.". An ordinary plan is answered as before. This is one check in front of the plan routes (`apps/api/src/modules/parties/off.ts`); no plan route was changed except the list.
- **B1, M1, M4, M5, M6: inside parties only.** Not fixed, only closed. M6 borrows the plan's six-day picker, which is right for plans.
- None of them shows one person's data to another.
- **With the setting on, the blocker and all six majors are back as the walk found them.** Fix them before switching on.

## Tests run

- API, on a local database, two runs: `Test Files  11 passed (11)`, `Tests  227 passed (227)` (all party tests, route table, guest site address, venue guard, plans, plans-restore, wiring2, link-crowd). `Test Files  16 passed (16)`, `Tests  254 passed (254)` (guests, worker, plan rules, feedback, and the new off tests again).
- Contracts: `Test Files  2 passed (2)`, `Tests  23 passed (23)`.
- Notices: `Test Files  15 passed (15)`, `Tests  278 passed (278)`. On a database: `Test Files  1 passed (1)`, `Tests  30 passed (30)`.
- Web, guest and party pages and brand assets: `Test Files  40 passed (40)`, `Tests  474 passed (474)`.
- Phone, party, feedback, activity and shell: `Test Files  32 passed (32)`, `Tests  403 passed (403)`.
- Website: `# tests 12`, `# pass 12`, `# fail 0`.
- Type checks: API, notices, web, phone and website, no errors. Lint on the changed files, no output. After those, only one notices database test, two READMEs and a comment changed.
- Web first-screen check: `First screens: 62 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 297.2 KB.` It runs with parties on, so the party pages are still measured.
- In a real browser: the built web app off and on, and the phone's web build off. Each typed address gave the page in the table. With it on, `/party/new` opened the form's sign-in.
- The full suite was not run.

New tests: `apps/api/test/parties/off.test.ts` (one case for each server route), `apps/web/app/(guest)/party/_tests/off.test.ts`, `apps/mobile/src/features/party/__tests__/off.test.tsx`, `packages/contracts/test/parties-switch.test.ts`, and one case each in the website and notices tests.

## Done when

- One setting, default off: yes. The phone's copy has the `EXPO_PUBLIC_` name.
- No way in from web, phone, website or tester's page: yes. A test on web and phone fails if a page outside the party pages links to one.
- A typed party address gets the ordinary page on web and phone: yes, tested and seen in a browser.
- The server refuses every party route, a test for each: yes. A party route added later is tested the same way without anyone listing it.
- With the setting on, as today: yes, the existing party tests run with it on.
- Nothing deleted: yes.
- No words that promise parties: yes, with the two lines under "Known limits".
- Existing parties not in Today or Plans: yes.
- Age words and plan routes unchanged: yes, but for the two points above (the list, and a party's ID).

## Known limits

- The app privacy page still says "Party guest answers: 90 days after the party". It is about answers already kept, so it is still true. Take it out if Nilay prefers.
- "Party" as a kind of public event stays ("Clubs, parties, live music", "Gigs, parties, markets"), and "Party" stays as the name of an ordinary plan's occasion where one already has it.
- A push about a party sent before the switch opens the "can't find" page.
- A reminder that falls due while parties are off is not sent later.
- While off, each signed-in call to a `/plans/<id>` route makes one more small database read.
- Staff still see reports about parties, and a person's data download and account deletion still cover them. That is on purpose.
- The phone was checked in its web build, not on a real phone.

## Left

- Nothing in this task. `STATUS.md` was not changed: it is written at the landing. The assigned branch's name does not follow the naming rule in CLAUDE.md.

# PT1: a personal invite code for each tester

Status: finished
Ran as: opus, effort medium
Branch: `claude/auth-guards-live-code-gnmi9a`, with main merged in up to `0730253ec`. Nothing was deployed and no staging setting was changed.

## What a tester sees

A tester types their number, then the invite code they were given (like `ABCDE-23456`). Nothing is texted. The code works only with their own number. They stay signed in on that phone. If they do sign in again, the same code works until its end date. If staff cancel it, their next call is refused and they are signed out.

## What changed

- **Switch.** `TESTER_CODES=on` turns it on. Empty or `off` leaves today's sign-in as it is. The API refuses to start with it and the open test sign-in both on, with either on in production, or with any other word.
- **Codes.** 10 characters, stored only as a keyed hash. Each is tied to one phone number when it is made, and the number is also kept only as a hash. It ends at the end of a Nairobi day, 90 days away at most. One live code per number.
- **Closed while it is on.** Texted codes, the open sign-in, Google, Apple and the store reviewer's number. Sign-ins made before the switch stop working too.
- **Wrong tries.** Per address: 10 an hour and 30 a day (a wider IPv6 block: 30 an hour). In total: 60 in 10 minutes. After that the answer is "too many tries".
- **Plain refusals.** Wrong, already used by someone else, or ended. Each answer is about the code only and is the same whether or not the number has an account, so nobody learns which numbers exist.
- **Making and cancelling.** Founder role only, on the console page `/testers`, or on the server with `node apps/api/dist/tester-codes.js make|list|cancel`. The code shows once. Making and cancelling go in the audit log without the number or the code.
- **Screens.** Web sign-in, plan and party links, venue pages and the phone app ask for the invite code when the API says so.
- **Web page size.** This work pushed `/plans/[id]` just over 300 KB. The bill note in the "Leave this plan" sheet now downloads when the sheet opens (`LeaveBillNoteLater.tsx`). The page is 299.8 KB.
- **Merge with main.** Three phone files clashed with pfsecmd (`Code.tsx`, `harness.tsx`, `fakeApi.ts`). Both sides are kept.
- **Migration.** One: `20261223120000_pt1_01_tester_codes.sql`.

The switch-over steps are on one page: `docs/ops/TESTER-CODES.md`.

## Tests run

After main was merged in:

- API sign-in, admin, wire and route table: `Test Files 10 passed (10)`, `Tests 150 passed (150)`
- Phone onboarding, shell and me: `Test Files 30 passed (30)`, `Tests 485 passed (485)`
- Web invite, guest and venue: `Test Files 36 passed (36)`, `Tests 410 passed (410)`
- Web plan pages: `Test Files 15 passed (15)`, `Tests 504 passed (504)`
- Console unit tests: `Test Files 14 passed (14)`, `Tests 110 passed (110)`
- Web page size: `First screens: 61 measured`, none over 300 KB, exit 0
- Type checks: API, phone and web, no errors

Before main was merged in (contracts and the database were not touched by that merge):

- Contracts: `Test Files 25 passed (25)`, `Tests 346 passed (346)`
- Database (coverage, b09, deletion, data rights, pf37a): `Files=5, Tests=2058`, PASS
- Web consumer, sign-in, view-as, guest and venue: 33 files, 458 passed
- Lint on the changed API, web, phone, console and contracts files: clean. The web plan files and the phone onboarding and shell folders were linted again after the merge: clean.
- `infra/staging/test-staging.sh`: both new checks ok, no failures seen
- The server command by hand on the local test database: make, list, cancel, cancel twice, bad command, bad number

Not run: the full suite (as briefed), browser end-to-end tests, a real phone.

## Done when

- **Nobody gets in without a live code:** met for accounts, with the switch on. Browsing signed out, and joining a plan by link with a first name, stay open as designed.
- **Every wrong path tested on the API, web and phone:** wrong, used up, ended, cancelled and too many tries have automated tests on all three. The web and phone tests use made-up API answers; the API tests use a real local database.
- **Both start-up guards have tests:** met (`apps/api/test/auth/tester-codes.test.ts`).
- **Existing sign-in tests still pass:** met.

## Known limits

- The number screen still says a six-digit code will be texted. That wording is approved copy, so it was left. The next screen explains the invite code.
- Someone who keeps guessing from many addresses can fill the total limit and hold up new sign-ins for up to 10 minutes. People already signed in are not affected.
- Everyone on one Wi-Fi shares one address limit.
- "View as" and the demo script need the open sign-in, so they do not work while codes are on.
- A cancelled tester's access token could still read the database service directly for up to 15 minutes, if that service were ever exposed. Staging does not expose it.
- The console cannot reach staging yet. Use the server command there.
- `/plans/[id]` has 0.2 KB of room left. The next change to it will need a trim.
- In this container `scripts/db-start.sh` failed on its first run (its missing-network check misreads docker's answer) and `turbo` could not start pnpm. Neither was changed.

## What is left

1. Land the branch. Deploy order: migration, API, then web and console.
2. Make a new phone build. Older builds have no invite code screen.
3. Follow `docs/ops/TESTER-CODES.md` to switch over. This needs Nilay's go-ahead.
4. Send each tester the privacy notice (T-NOTICE-1) before staff type their number. The notice and storing consent (docs/legal/19) are not built here.

## Shared lines for the orchestrator

- STATUS.md: "PT1 personal invite codes: built and tested, off by default. Next: deploy, new phone build, then the switch-over in docs/ops/TESTER-CODES.md."
- DECISIONS.md (suggested, Nilay's call): "Once TESTER_CODES is on, personal invite codes replace the open test sign-in on staging (#44). The open sign-in stays for local tests and demo data."

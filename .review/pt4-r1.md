Round: 1
Findings: 9
Blockers: 0
Majors: 1
Minors: 8
Tests: fail (1 old API test and 1 old phone snapshot; both fail the same on main without this branch. Everything else passes.)

Checked: the pt4 build branch (`pt4-tonightly-build-vh0qh2`) at `a7e420ed0`, merged locally with `origin/main` at `f58ce8595618f53070db215cbc946f4d01a6e902`. No conflicts. Not pushed.
`main` moved during this check, from `f8a1fbb11` to `f58ce8595`. The new commit changes API files, so every API test, every API module test and the type checks for the API, web and phone ran again on the newer merge. The web, phone, contracts, notify and WhatsApp files are the same in both merges, so those suites ran on the first one only.
Reviewer: a fresh session that did not write the code. Made-up data only, on throwaway local databases.

**Fix one thing before testers are let in.** The guard in the API is sound: a real venue's number, links and message texts were gone from every answer tried, and every booking write was refused. But the web server keeps its own copy of a place page. If the switch is turned on the way our runbook says, that copy can still show a real venue's Call and WhatsApp buttons.

## Done when

| Line | Result |
|---|---|
| A test lists every way out and fails if a new one skips the guard | **Met for the API and its services.** Six guards were taken out one at a time, and the test failed each time. The list does not cover pages the web server has kept (finding 1). |
| Each way is tried with a real-looking venue and refused | **Met in the API.** On the web, not met just after the switch (finding 1). |
| Every made-up venue carries its label on web, phone and the guest page | **Met** on the main pages. The builder's note about small lists is true. |
| Plan row PT4: no message can reach a real venue | **Not met until finding 1 is fixed.** |

## Findings

1. [major] `docs/ops/TESTER-CODES.md:26` (step 4), with `infra/staging/compose.yaml:88`, `infra/staging/deploy.sh:208` and `apps/web/src/consumer/lib/server-api.ts:9`. **After the switch, the web can still show a real venue's number and its Call and WhatsApp buttons.**
   - Why: the web server keeps place and event answers for up to 10 minutes. After that, it gives the old copy to one more visitor while it fetches a new one. So a page opened before the switch and not since shows the old copy to its next visitor, even days later.
   - The runbook deploys this version first, then changes only `TESTER_CODES` and deploys again. The second deploy changes nothing in the web image or its settings, so the web container is not replaced and keeps its copies. This part was read from the files, not run in Docker.
   - Tried with a production build of the web and the real API:

     | When | Number and buttons on the page | "Booking isn't available" note |
     |---|---|---|
     | Testers off | shown | no |
     | Just after the switch | **shown** | no |
     | 5 minutes after | **shown** | no |
     | 10 minutes after, first visitor | **shown** | no |
     | 10 minutes after, second visitor | gone | yes |

     The API itself answered correctly the whole time.
   - Smallest fix: pass `TESTER_CODES` to the `web` service in `compose.yaml` too. Its settings then change with the switch, so the container is replaced and starts with no copies. Add the check to `infra/staging/test-staging.sh`, and a line in the runbook: after the switch, open a real place and look for the note.
2. [minor] `apps/api/src/lib/venue-guard.ts:260-265`. When a link to a real venue's site or tickets is refused, the refusal still carries the venue's address in a header. Browsers do not follow it and no page shows it, so nobody is sent there. The code comment says no redirect carries a contact. Fix: drop the old answer before refusing, as the code below it already does, and test that the header is gone.
3. [minor] `apps/api/src/lib/venue-guard.ts:134`. The clean-up of a venue's own words takes out too much and too little.
   - Too much: "P.O. Box 12345-00100" in an address becomes "[hidden in this test]", and so does a full date followed by a time.
   - Too little: a web address with no "www", an "@name", and a number written with long dashes or slashes stay in the text. The app makes no button of them.
   - Fix: leave post boxes and dates alone, and add the missing shapes to the test.
4. [minor] `apps/api/src/lib/venue-guard.ts:239`. The guard asks the database about every answer, even one that names no venue. With the database down and testers on, `/health` gives a plain error 500 in place of "database: down". The monitor still raises an alarm but loses the reason, and Docker marks the API as unhealthy. Fix: skip the database when the answer holds no ids.
5. [minor] `docs/legal/19-tester-privacy-check.md:117,210,312,357`. The draft notice for testers still says "If you call or message a place yourself, that is real", and the table says the buttons are on. Question 11 there asks Nilay whether to hide them. This branch hides them, and its hand-over does not mention that page. Fix: update the page when this lands. The notice should still ask testers not to look a venue up and call it.
6. [minor] `apps/web/app/(consumer)/night/_night/NightView.tsx:99`. The web night page still says "To book from here, message or call the venue yourself", at a real place too. Fix: show the test note there when the place has one.
7. [minor] `apps/mobile/src/features/ask/components/OptionCard.tsx:116`, with `actions.ts:39`. For a place Tilly finds on the web, the phone's "Source" button and a tap on the card do nothing while testers are on, because the link is gone. Read in the code, not tried on a phone. Fix: hide the button and say the link is hidden in this test.
8. [minor] `apps/api/src/modules/bookings/agent/routes.ts:164`. A made-up venue with a number outside the reserved range is treated as real, which is safe. But it shows both "Made-up venue" and "Booking isn't available in this test", and Tilly still drafts a booking there that fails at the send. The hand-over asks for this to be checked before testers start, but gives no way to check. Fix: refuse the draft too, and add a read-only count of such venues to the runbook.
9. [minor] `docs/ops/TESTER-CODES.md:26`. The page says the API refuses to start if WhatsApp, SMS or email keys are in `.env.staging`. On staging, `compose.yaml` passes only `SMS_PROVIDER` to the API, so other keys there are never seen and nothing is refused. This is harmless, because nothing can use them either. Fix: say so, so nobody takes a clean start as proof that the file is clean.

## What was tried

- **A real-looking place on the merged API:** its number was empty and its site link was refused.
- **The builder's journey test on a database:** passes on both merges. It covers booking by call, message and walk-in, the desk, alerts, Tilly, reminders and older bookings.
- **Test strength:** taking out the guard around the API, one field, the check on streamed answers, the check on self-booking, the check on desk requests, or the start-up check each made the guard test fail.
- **Things that must not break:** the data download is a zip file and is not touched. A venue owner's own form keeps its numbers. The phone's sign-in still works against the merged API (first merge).
- **With testers off:** the builder's test shows the same answers as before.
- **Rules:** no migration, no new personal data, and nothing in the change names an AI tool.

## Limits the builder wrote down

Read and agreed: maps and rides stay, people can look a venue up themselves, typed chat and Takes are not checked, and staff see the real record. One correction: the web night page's Apple Maps and Uber links also carry the venue's name, not only its position.

## Tests

On the merge with `f58ce8595`:

- API, full suite in four parts, each on its own database: `Tests 506 passed | 1 expected fail (507)`, `Tests 382 passed | 5 expected fail (387)`, `Tests 2 failed | 552 passed | 4 expected fail (558)`, `Tests 517 passed (517)`
- API modules, each with its own settings:

  | Module | Count |
  |---|---|
  | advisory | `Tests 39 passed (39)` |
  | ask | `Tests 124 passed (124)` |
  | consents | `Tests 31 passed (31)` |
  | editorial | `Tests 6 passed (6)` |
  | freshness | `Tests 20 passed (20)` |
  | seen | `Tests 20 passed (20)` |
  | takes | `Tests 1 failed | 142 passed (143)`, then `Tests 143 passed (143)` |
  | whatsapp | `Tests 82 passed (82)` |
  | whatsapp/test-offline, with a database | `Tests 29 passed (29)` |

- Type check: API, web and phone pass. Lint: API passes.

On the merge with `f8a1fbb11` (same files for these packages):

- Contracts: `Tests 357 passed (357)`
- Notify: `Tests 278 passed (278)`; database: `Tests 116 passed (116)`; SQL: `total 27 checks, 0 failed`
- WhatsApp service: `Tests 870 passed (870)`
- Web: `Test Files 162 passed (162)`, `Tests 2508 passed (2508)`
- Web first screens: `63 measured, 0 over 300.0 KB; biggest /me at 299.8 KB`. The next change to that page may fail this check.
- Phone: `Tests 1 failed | 2112 passed | 2 skipped (2115)`; phone against the API: `Tests 5 passed (5)`
- Type check: contracts, notify, WhatsApp and `tests` pass. Lint: contracts, notify, WhatsApp, web and phone pass.

### What failed, and why it is not this branch

| Test | On main without this branch |
|---|---|
| API `plans-late-close.test.ts`, "a vote that lands before the worker's lock look does not put it off" | Fails the same on `f8a1fbb11` and `f58ce8595`, every run |
| Phone `screens.test.tsx`, "Ask (answer)" snapshot (a new "Book" button is not in the saved picture) | Fails the same on `f8a1fbb11` |
| API `plans-late-close.test.ts`, "an older plan (no group loop) for soon" | Failed once in the full run, passed when the file ran again on the merge and on main. This branch does not touch it |
| Takes, "switches off (the default)" | Failed once: the test forbids "1210" in the answer, and a random id held those digits. Passed on the next run. Not from this branch |

Not run: Docker staging, a real phone, Safari, the full browser tests, and any deployed address.

Verdict: fix needed (finding 1). The eight minors can be one small later row.

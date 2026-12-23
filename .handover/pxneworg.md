# pxneworg: a new organiser when the organiser deletes their account

Status: finished
Model and effort: the model named on the brief's Model line, effort medium.
Branch: `claude/organizer-deletion-cleanup-spbgi1`, from `origin/main` at `dfcf13d55`.
Note for the merge: the branch name breaks decision 146. This session was assigned it and may push nowhere else; rename it on landing. `STATUS.md` is left to the landing session, as before.

## What changed for people

- The organiser asks for their account to be deleted. The next organiser takes over within one pass of the worker, not seven days later: the co-organiser, else the member who joined first. It is the same rule and the same code as when an organiser leaves.
- Everyone in the plan is told: a notification by the usual channels ("There's a new organiser for dinner. See the plan."), a line in the plan chat, and the change on the plan. The new organiser reads "You run this plan now". With a booking to take over they get the existing booking message instead, not both. Members who said they are out are not told.
- Guests on the link see "This plan has a new organiser: Brian." on their page. Guests have no other channel for plan changes.
- The web plan header no longer says "Someone is organising". With no name to show, it says only what the plan is.
- No message holds a name, of the old organiser or the new one.
- The words on the delete screens (web, phone, site) and the privacy notice say all this.

## Rules set in the build (DECISIONS #58; Nilay to confirm the first two)

- **At the request, not on day seven.** The person is signed out and their name hidden from that moment, so nobody could run the plan for a week.
- **They change their mind:** they keep their account and stay in the plan as a member. The new organiser keeps the plan.
- **Nobody else can run it:** the plan waits while they can come back. When the account goes, it is called off and its members are told.
- On an "I decide" plan the organiser's name is not shown on the link after the change: the new organiser was never asked.

## Where

- `apps/api/src/modules/plans/organiser-gone.ts` (new), `handover.ts`: job `plan.organiser_gone`, queued with the deletion request. The nightly `system.retention_sweep` does the same before and after it deletes accounts. That also repairs live plans left with no organiser earlier.
- `supabase/migrations/20261224020700_pxneworg_01_new_organiser.sql`: `plan_changes` takes `organiser`; a trigger takes the deleted person's name out of Plansy's own chat lines, the reasons for a pick, and what friends were sent; bookings already under the new organiser's name keep it.
- The name of someone waiting to be deleted is hidden from guests, the link preview, WhatsApp, the plan card and notifications.
- Notify: type `plan_new_organiser`. Contracts: optional `newOrganiser` on the guest card.

## Tests run

- API, new test through the real request, job and nightly worker (`apps/api/test/integration/pxneworg.test.ts`): 11 tests, in the first line below.
- API plans (half), route table, album, pxneworg: `Tests  1 failed | 309 passed (310)`. The one failure is `plans-late-close.test.ts`, "a vote that lands before the worker's lock look does not put it off". It fails the same way on untouched `origin/main`.
- API plans (other half), privacy, consent, wiring2: `Test Files  17 passed (17)` `Tests  288 passed (288)`
- API guests, bookings, bills, worker, parties, sign-in: `Test Files  28 passed (28)` `Tests  400 passed (400)`
- API modules with their own settings: takes 124, ask 20, seen 20, whatsapp 82, whatsapp offline 20 (9 skipped), freshness 143, editorial 6, advisory 39, consents 31: all pass.
- Notify: `Tests  279 passed (279)`; its database tests: `Tests  116 passed (116)`; its SQL: `total 27 checks, 0 failed`
- Database, 8 files (012, both idecide, pf37a, pfgdel, pt3a, pxleftshare, pxneworg): `total 266 checks, 0 failed, 0 files with problems`
- Contracts: `Test Files  26 passed (26)` `Tests  359 passed (359)`
- Web (`(guest)`, `consumer/plan`, `me/privacy`): `Test Files  63 passed (63)` `Tests  1081 passed (1081)`
- Phone, all: `Tests  1 failed | 2151 passed | 2 skipped (2154)`. The failure is the "Ask (answer)" picture in `screens.test.tsx`; it fails the same way on untouched `origin/main`.
- Site: 26 pass, 0 fail; `astro check` 0 errors.
- Type checks (contracts, api, web, mobile, notify) and lint on the changed areas: exit 0.
- Web first-screen check: `First screens: 63 measured, 0 over 300.0 KB; biggest /me at 299.9 KB.`

Found in review and fixed: the nightly pass queued a lock check for every plan it handed over. With 51 plans that filled a whole worker pass and held up other jobs. A hand-over changes no vote, so the check is gone.

## Done when

- Next organiser at once, by the rule for leaving: done.
- Everyone told on app, web, usual channels, guests included: done.
- No "Someone is organising"; guests do not see the deleted organiser's name: done.
- No personal data of the deleted person stays or appears in the message: done for what Plansy wrote, except the cases below.
- Decision recorded: done, `DECISIONS.md` #58.
- Tested through the real deletion job: done.
- Database step numbered 20261224020700: done.
- Tests, type checks and first-screen check: run, with the two failures above that `main` has too.

## Known limits

- What people typed themselves stays, with any name in it: chat words and plan titles.
- If the person changed their first name earlier, lines written under the old name keep it.
- During the seven days their name can still show in the photo album and as the payer of a bill, as before.
- What a venue was already sent under the old name is not recalled. The new organiser is asked to tell the venue, as when an organiser leaves.
- Parties are not covered. A plan that has already happened gets no new organiser.
- When an organiser simply leaves ("Can't make it"), the group still gets no message about the new organiser. That was not in the brief.
- `/me` has 0.1 KB left under the first-screen limit. The next change to it may go over.
- `pnpm -r build` fails in `services/whatsapp` on `rootDir`; this work does not touch that package's code.
- Screens were checked by tests, not by eye.

## What is left

- Nilay: confirm the timing and the change-of-mind rule in DECISIONS #58.
- Landing: rename the branch, update `STATUS.md`.

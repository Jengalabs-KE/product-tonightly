Round: 1
Findings: 7
Blockers: 0
Majors: 1
Minors: 6
Tests: 1 failed on the new main (finding 1); everything else passes

Checked: the piece's first branch (`pxterms-build`) at `08bd836db`, merged locally, not pushed. First with main at `845407c87` (clean), then again with main at `f2e09489a`, which landed during this check (only `STATUS.md` clashes). Reviewer: a fresh session that did not build this. Nothing was fixed.

The record itself is sound: right rows, right rights, server time, safe repeats. One test must be put right before it lands.

## Major

1. **[major] The merged result fails a phone test on today's main.** `apps/mobile/src/features/onboarding/terms.ts`, `const sending = new Set<string>()`.
   Main now has `apps/mobile/src/shell/__tests__/onePersonStores.test.ts`. It lists everything the phone app keeps in memory outside its pages, and says for each what happens when the person leaves. `terms.ts: sending` is not on the list. Main alone: 15 passed. With this branch: `Tests  1 failed | 487 passed (488)`, `is on the list, with what happens to it when the person leaves`.
   Needed: clear it with `forgetWithPerson` and list it as "goes", as `homeSafeTell.ts: inFlight` is, or list it with a reason to stay. I found no harm to a person from it: it holds account IDs only while a send is under way.

## Minor

2. **[minor] Someone stopped at the name step from before this change is not asked, and gets no record.** Web `SignIn.tsx` (`hasTerms`) and phone `Name.tsx` (`readTerms`) take an old copy, one with no `sent` mark, as agreed. That copy is never sent. Tried on the web: page opened again at the name step, no box shown, name saved, nothing sent. The phone reads the same way; I did not run it there. They are asked at the next sign-in.
3. **[minor] An account waiting to be deleted is not asked when it signs in and is then kept.** Both apps go to the privacy page before they look at `askTerms`. Tried on the web; read in the phone's `Code.tsx`. "Keep my account" does not ask either, so there is no record until the sign-in after. Not in the known limits.
4. **[minor] A full account that signs in on a plan link is not asked there.** `apps/web/app/(guest)/_components/SignIn.tsx` does not look at `askTerms`. By reading only. The known limits name the venue page, not this one.
5. **[minor] A failed read of the new table stops every sign-in.** `startSession` reads `terms_records` inside the sign-in. A failed write blocks nothing, as asked, but the API without the database step would refuse everyone. The hand-over gives the right order. The lander must keep to it.
6. **[minor] The biggest web page is at 299.3 KB of 300 on the new main.** It passes, with 0.7 KB left. Measure again if anything else for the web lands beside it.
7. **[minor] The hand-over has the wrong name.** At landing: this task's part becomes `.handover/pxagreed.md`; `.handover/pxterms.md` goes back to main's text, unchanged. `STATUS.md` on the branch points to `.handover/pxterms.md` for the four questions, so that line must change too.

## What was asked, line by line

| Must | Result |
|---|---|
| Keeps account, document, version, time | **Met for the terms of use.** The API and table also take the privacy notice, but no app sends it: the box does not name the notice. This is the builder's question 1, for Nilay. |
| Web and phone send it when the box is ticked | **Met**, right after sign-in, or from the name step. |
| An account from before is asked once at the next sign-in | **Met** on the main paths. Gaps: 2, 3, 4. Someone who closes the new step is asked at the sign-in after (written in the hand-over). |
| A failed write never blocks sign-in and goes again | **Met.** Web: next page load, or connection back. Phone: app start, or app to the front. |
| In the data export | **Met**, with the time. |
| On deletion follows docs/legal | **Met as proof of consents** (7 years, notice sections 8 and 9). docs/legal does not name terms records, so this is question 3 for Nilay. |
| No age asked | **Met.** |
| Old phone builds keep working | **Met by design**: one extra optional field and one new route. No old build was run. |

## Database and rights

- **Who can write:** only the API's service role, and only add. A signed-in person cannot add, change or delete. The service role cannot change or delete. The owner is stopped by triggers.
- **Who can read:** a person sees only their own rows. Signed out: refused. Staff see none through their own login.
- **Whose record:** the API takes the account from the sign-in, and refuses a user ID or a time in the body. Guests get 403, signed out 401, unknown versions 400.
- **Time:** the database sets it over anything sent. A tick sent late carries the time it arrived.
- **Repeats:** one row per account, document and version, also for several at once. A repeat gives the first time back.
- **Run twice:** I ran the step two more times, committed, on a full database. Both functions it edits, the policy and the three triggers were the same after.
- **Number:** `20261224090000` is still last on main. An old branch (`pwfix-resend`) uses the same number, but main already holds that step as `20261224060400`, so there is no clash.
- **Order:** database, API, web, then phone. Right. A new app on the old API keeps the tick as not sent.

## Tests run

On main at `845407c87`:
- Database, all migrations from zero, 0 not ok: `001_coverage` 1937, `002_people_places` 71, `006_data_rights_retention` 70, `012_deletion` 51, `014_small_guards` 18, `015_b09_api` 35, `pt3a_deletion_list` 23, `pxterms_terms_records` 23.
- API (terms, route table, coverage, privacy, auth, demo reset): `Test Files  12 passed (12)`, `Tests  196 passed (196)`.
- Contracts: `Test Files  1 passed (1)`, `Tests  10 passed (10)`.
- Type checks: contracts, API, web, phone clean. Lint of the changed files clean.

On main at `f2e09489a`:
- Phone onboarding: `Test Files  14 passed (14)`, `Tests  177 passed (177)`.
- Phone shell: `Test Files  1 failed | 30 passed (31)`, `Tests  1 failed | 487 passed (488)` (finding 1).
- Web, terms and every test that loads sign-in or the session: `Test Files  55 passed (55)`, `Tests  528 passed (528)`.
- Web and phone type checks clean. Page size: `67 measured, 0 over 300.0 KB; biggest ... at 299.3 KB`.

`lostAnswer.test.tsx`, which failed once for the builder, passed in both of my runs.
Not checked: the screens by eye, a real phone, an old build. The database and API tests were not run again on the newer main.

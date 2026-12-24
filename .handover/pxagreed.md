# pxagreed: proof of who agreed to which terms, and when

Status: finished
Ran as: opus, medium effort. Branch: the one this session was assigned (its name holds a vendor's name; rename it when it is landed).

## What changed
A person who ticks the terms box now has a record at the server: account, document, version, and the server's own time. Before, the tick stayed on the device.

- **Database:** one new step, `20261224090000_pxterms_01_terms_records.sql`, after main's last (`20261224080000`). Table `terms_records`: rows can only be added, one per account, document and version. A person reads only their own; staff read none. It is in the data export and in the nightly sweep. Safe to run twice.
- **API:** `POST /me/terms` takes a document and a version it knows. A repeat adds nothing and gives the first time back. The answer to a sign-in carries `askTerms: true` when the account has no terms of use record. A renewal of the sign-in never does.
- **Web and phone:** the tick goes to the API right after sign-in. Nothing waits for it. If it fails, the device keeps it as "not sent" and tries again: the web when a page opens or the connection is back, the phone at app start and when the app comes to the front.
- **An account from before:** after its next code it sees one step with the same box and the same words, then goes on. New plain words around the box: "Welcome back, Amani." and "One thing before you go on." (No legal words.) "Use another number" is there too.
- On the phone, that way out and the terms box moved from the name step into two shared files. The name step looks the same.

## Release order
1. Database step `20261224090000`. It must be first: the API reads the table at every sign-in.
2. API.
3. Web.
4. Phone builds, any time after.

Old phone builds keep working: they ignore the new field, and their people are asked once they have a new build and sign in. A new web or phone against an old API asks nobody and keeps the tick as "not sent".

## Questions for Nilay
1. **Privacy notice.** Only the terms of use are recorded today. The box does not name the privacy notice, and the web's `/privacy` is a summary, so a record of agreeing to it would not be true. The table and the API already take `privacy_notice` `PN-1`. Should the box name it, once the full notice is published?
2. **Community rules.** The phone's box says "Terms of use and Community rules"; the web's says only "terms of use". The record names only the terms of use. Should both say the same, and should the rules get a version?
3. **After an account is deleted.** docs/legal has no rule for terms records. They follow what `consents` does today: the row stays under a bare account ID and the nightly sweep removes it after 7 years. Is that right for terms too? The delete-account pages already say it: "Proof of your consents (what you agreed to, and when): 7 years".
4. docs/legal/19 (row 41, finding 21) still says the tick is only on the device. Not changed, as told.

## Guests
Out of scope. Guests on a plan link tick no terms box today, so they are not asked and the API refuses a record from them. A guest who later makes a full account is asked at sign-in.

## Tests
Only the changed files and those beside them. The full suite was not run.

- Database (pgTAP), 0 not ok in each: `pxterms_terms_records` 23 ok, `001_coverage` 1937, `002_people_places` 71, `006_data_rights_retention` 70, `014_small_guards` 18, `015_b09_api` 35, `pt3a_deletion_list` 23.
- Contracts: `Test Files  1 passed (1)`, `Tests  10 passed (10)`.
- API, `terms`, `route-table`, `coverage`, `privacy`: `Test Files  4 passed (4)`, `Tests  35 passed (35)`.
- API, `test/auth`, `test/privacy`: `Test Files  8 passed (8)`, `Tests  163 passed (163)`.
- API, `demo-reset`, `consent-latest`, `consent-switch`: `Test Files  3 passed (3)`, `Tests  30 passed (30)`.
- Web, sign-in and its neighbours: `Test Files  12 passed (12)`, `Tests  213 passed (213)`. Then one more in `terms-record.test.tsx`: `Tests  9 passed (9)`.
- Phone, all of `features/onboarding` and `shell`: `Test Files  42 passed (42)`, `Tests  626 passed (626)`. Then two more in `termsRecord.test.tsx`: `Tests  11 passed (11)`.
- Type checks and lint clean: contracts, API, web, phone.
- After main was brought in (stack-k; only STATUS.md clashed): database `012_deletion_test` 51 ok and `pxterms_terms_records` 23 ok, 0 not ok; web terms, site pages and privacy `Test Files  9 passed (9)`, `Tests  43 passed (43)`; web and phone type checks clean; page size the same.
- Phone onboarding after main: the first run, beside a web build, had `Tests  1 failed | 174 passed (175)`: `lostAnswer.test.tsx`, "whose save and whose removal both went unanswered". Then that file passed 9 times out of 9, and the folder again `Test Files  13 passed (13)`, `Tests  175 passed (175)`. The test looks at the screen right after the call leaves, and its food screen is not changed here, so a busy machine is the likely cause. Not proved, not changed.
- Web page size: `67 measured, 0 over 300.0 KB; biggest /plans/… at 299.2 KB`.

The new web test found a real fault, now fixed: an answer that came back after a sign-out wrote that person's copy into the browser again.
Not checked: the screens by eye in a browser or on a phone.

## Done when
1. API stores account, document, version and time at the tick, web and phone, server time, repeats add nothing: **yes for the terms of use**; the privacy notice is ready at the API but not sent (question 1).
2. An account from before is asked once at its next sign-in, and only then; a failed write blocks nothing and goes again: **yes**.
3. In the data export; deletion as `consents` today; no period invented: **yes** (question 3).
4. No age asked; guests named: **yes**.
5. No text in docs/legal changed, box words the same: **yes**.
6. Database step numbered last, safe twice, own rows only: **yes**.
7. Old phone builds keep working: **yes**, by design: the change only adds a field and a route. No old build was run.

## Known limits
- "Asked once" means once it is answered. Someone who closes the page or app at the new step goes on using it, and is asked at the sign-in after.
- A tick sent late carries the time the server took it, not the time of the tick.
- A tick not yet sent is lost when the person signs out. They are asked at the next sign-in.
- Ticks made before this change are not sent, as their time could not be proved. Those people are asked.
- Someone who first signs in on a venue page has an account with no terms record. They are asked at their first sign-in in the app or on the main site.
- A new version of the terms does not ask anyone again. Add it to `TERMS_VERSIONS` in `packages/contracts/src/terms.ts` before an app sends it; a test in each app fails if that is forgotten.
- The biggest web page has only 0.8 KB left under the 300 KB limit. Another branch landing beside this one could pass it.

## What is left
Nothing in this brief. The review, and the four questions above.

# pxterms: proof of who agreed to which terms, and when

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

---

# Earlier task with the same name (already on main), kept as it was

## pxterms: the terms of use page

Status: finished

### What changed
- New web page `/terms`: `apps/web/app/(consumer)/terms/page.tsx`. The words of `docs/legal/02-terms-of-use.md`, title to section 14, with every [bracketed] gap left as written. "Draft" notice at the top. Readable signed out. Print styles hide the bars and use dark ink.
- The one change to what you see: the `[link]` after "privacy notice" is a link to `/privacy`. `/child-safety` and `/delete-account` are links only when `NEXT_PUBLIC_LANDING_URL` is set.
- Landing site `/terms/` already existed (`apps/site/src/pages/terms/index.astro`) but did not show the accepted version: line 12 said `const version = 'Terms of use, draft 0.3';`. Its closing line now also says `Version: TOU-1.` The phone's link (site of the privacy address + `/terms`, `apps/mobile/src/shell/config.ts:46-50`) lands there when the landing site serves the privacy notice.
- No legal wording changed. `SignIn.tsx` not touched.

### Tests
Both new tests failed first: the web one because the page did not exist, the site one with `terms page does not show TOU-1`. I also changed "18 or over" to "16 or over" on the page: the same-words test failed. Then I put it back.

Web, `app/(consumer)/terms`, `app/(consumer)/_lib/test`, `src/consumer/test/nav.test.ts`:

     Test Files  3 passed (3)
          Tests  217 passed (217)

Site, `pnpm --filter @tonightly/site test` (the package's whole small set; it builds the site):

    # tests 24
    # pass 24
    # fail 0

Web `tsc --noEmit` clean. ESLint on the new folder clean. Site `astro check`: 0 errors. The full suite was not run.

Checked in Chromium: signed out, 360 px wide, dark theme: status 200, no sideways scroll. Print to A4: 3 pages, black on white, no bars.

### Done when
- A test that failed first and passes now: yes (web page and site version mark).
- Type check clean: yes.
- Only a real phone can show (not claimed): that the phone app's "terms of use" link opens the page in the phone's browser on a real build; how it reads and prints in iOS Safari and Android Chrome; screen reader use.

### Legal links that lead nowhere, or to the wrong place
Lead nowhere:
1. Web sign-up "terms of use" (`/terms`): fixed by this task.
2. `[link]` after "community rules" in the terms: no page publishes `docs/legal/04-community-rules.md`, on web or site. Left as plain text.
3. `[link]` after "takedown policy" in the terms: no page publishes `docs/legal/05-takedown-policy.md`. The site's `/takedown/` is a request form, not the policy, so it is left as plain text.
4. Only where `NEXT_PUBLIC_LANDING_URL` is not set at build: the guest privacy notice link (`app/(guest)/_components/SignIn.tsx:21`), the venue sign-in privacy link and the venue takedown links (`app/(venue)/_lib/config.ts:19`) point at `http://127.0.0.1:5184`. I did not check what any deployment sets.
5. Only where `EXPO_PUBLIC_PRIVACY_URL` is not set: the phone's privacy and terms links point at the phone itself (`config.ts:33,48`). The app already logs the missing setting.

Wrong or weak:
6. Guest sign-in "Privacy notice" opens the website-forms notice (`/privacy`), not the app notice (`/privacy/app/`).
7. Guest sign-in shows no terms link and asks for no acceptance, although `/terms` says guests can join a plan.
8. Web sign-up's terms link opens in the same tab (`src/consumer/session/SignIn.tsx:242,282`), so what was typed is likely lost on the way back. For pxname: add `target="_blank" rel="noopener noreferrer"`.
9. The site's `/terms/` words differ from the document: the privacy, child safety, delete account and removal sentences are reworded, "from V1" reads "in a later version", "(privacy notice, section 8)" is missing, and the date is filled in where the document has `[date]`. Not changed here (no wording changes). Someone should say which text is the true one, because phone users may read this one.

Fine on inspection: web footer and no-account `/privacy`, `/me/privacy`, `/venues/terms` (web and phone), the site's footer, support and child safety links, the WhatsApp `/privacy` link (if its base address is the web app or the site).

### Shared file lines, not made (optional)
- `apps/web/app/(consumer)/sitemap.ts`, after the privacy line: `{ url: `${SITE_URL}/terms`, changeFrequency: "monthly", priority: 0.2 },`
- `apps/web/src/consumer/components/Nav.tsx`, after the Privacy footer link: `<Link href="/terms">Terms<LinkWait /></Link>`

### STATUS.md line
pxterms (23 Dec): `/terms` is on the web, word for word from docs/legal/02 ([TOU-1], marked Draft); the site's terms page names TOU-1. Open: no community rules or takedown policy page; the site's terms wording differs from the document.

### Known limits
- The page is written out by hand. A change to the document fails the test until the page is changed too.
- When the advocate approves the text, set `DRAFT = false`. The test says when.
- `origin/main` moved during the session (`a4d287dba`); not merged in.

### What is left
Items 2, 3 and 6 to 9 above.

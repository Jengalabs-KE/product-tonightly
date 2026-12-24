Round: 2
Findings: 3
Blockers: 0
Majors: 0
Minors: 3
Tests: pass

Checked: `pxdel-fix1-7qum2v` at `aceeb978d`, merged locally with `origin/main` at `9da3f1079`. The merge was clean and was not pushed. Both were still the newest at the end.
Reviewer: a fresh session that wrote neither the change nor the repair. Made-up data only. Nothing was fixed.

**Verdict: clean. Both majors are closed, and every new or changed sentence is true to what deletion does on main today.** The three minors can wait.

## The seven findings of round 1

| # | Round 1 | Now | How checked |
|---|---|---|---|
| 1 | Major: what stays of an approval | **Closed** | Both delete pages and the app notice (text and table) say an approval stays as it was shown, 7 years, and can include the name and notes. The new test runs the real nightly job and finds exactly that. The booking's own name and notes are cleared, also in the booking helper's copy |
| 2 | Major: venue claims | **Closed** | The pages speak of claims made in the account, without a name. Website claims have their own sentence and the email address. One keep time on both pages |
| 3 | Minor: a crew's name | Closed | A crew named by a deleted person, with one other member, kept its name |
| 4 | Minor: deletion list has no time | Closed | 45 days, as in `docs/runbooks/restore.md:159` and `infra/monitoring/backup-lib.sh:26` |
| 5 | Minor: app notice reads as a full list | Closed | "such as", and a link that lands on the list |
| 6 | Minor, for the advocate: `docs/legal/19` | Open on purpose | Nothing in `docs/legal` was changed |
| 7 | Minor: lines checked only as text | Closed | Two database tests, see below |

## Every new or changed sentence against main

| Sentence | Where | True? | How checked |
|---|---|---|---|
| What you approved, as we showed it to you, with the random ID: 7 years | delete page (site and web), app notice | Yes | database test; the nightly job deletes it 7 years after the tap |
| For a table booking that can include the name and notes, even after the booking no longer has them | same | Yes | database test; `private.delete_account`, `private.pb5_scrub_agent_memory` |
| What Plansy did for you, with the random ID: 7 years | delete page, app notice | Yes | `agent_actions` holds the action, the item and IDs. No code writes the person's words there |
| A claim made in your account: role, any link, random ID; 7 years after it ends | delete page | Yes | database test; both routes that save a claim. See minor 1 for later |
| If it is still open, it ends when your account is deleted | delete page | Yes | run for a waiting claim and a verified one |
| A website claim is not tied to your account, so it stays; email us | delete page | Yes | database test. The form cannot save an account ID |
| Things typed for others, a crew's name too: as long as the plan or crew is kept | delete page, app notice | Yes | run, see 3 above |
| Deletion list: 45 days | delete page | Yes | `infra/monitoring/deletion-list.sh`, read, not run |
| "We also keep some records, such as ..." and "lists more of what stays" | app notice | Yes | |
| New table row: what you approved, 7 years | app notice | Yes | as above |
| Venue claims: until the claim ends, and 7 years after that | website notice | Yes | run: ended over 7 years ago goes, ended 6 years 11 months ago stays, still open stays. See minor 2 |
| Events: while the listing is on Plansy | website notice | Not new | old words, now on a line of their own |

The list on the website and the list in the web app are the same, word for word. No old wording ("with the name you gave", "while the listing is on Plansy" for claims) is left on any screen.

## Minors

1. **[minor, for later] The claim line is true only while claims by documents are closed.** `apps/site/src/pages/delete-account/index.astro:67`, `apps/web/app/(consumer)/delete-account/page.tsx:73`. It names the role, the link and the ID. A claim record also has room for papers the venue sends in. No one can send any today: the venue terms are not final (`packages/contracts/src/listings.ts:75`). Fix, before the terms are made final: name the papers in this line, and make sure account deletion covers the files.
2. **[minor] "Your contact details" can be read as the name too.** `apps/site/src/pages/privacy/index.astro:89`. After 12 months only the phone or email goes. The name, role and link stay with the claim until 7 years after it ends. Fix: "Your phone or email goes 12 months after we last spoke. Your name and role stay with the claim."
3. **[minor] Same version date, new words.** `apps/site/src/lib/forms/schema.ts:17`. The website notice now gives a longer keep time for claims, but keeps the version `2026-12-24`, which each form entry saves as the text the person agreed to. The repair's hand-over says this too. If the earlier words of that date were ever live, move the date when this lands. If not, nothing to do.

## The two database tests

- They run the real nightly job, not a copy of it.
- Each fails when it should. Tried here on changed copies of the file: approval details emptied (test 25 fails); website claim ended (test 24 fails); a name put on the account's claim (test 24 fails). In each run the other 50 passed.
- The comment above them names the pages to change if one fails.

## Tests run

- database, fresh, all 163 migrations: `012_deletion` 51 ok, `007_site_forms` 37 ok, `003_plans_bookings_payments` 97 ok, `006_data_rights_retention` 70 ok, `001_coverage` 1929 ok, `pf37a_account_deletion` 37 ok, `pt3a_deletion_list` 23 ok, `pxleftshare_parts_stay` 23 ok, `pxneworg_new_organiser` 10 ok, `pxeight_kept_photos` 25 ok. 0 not ok, 0 errors in all ten
- site (`app-privacy`, `legal-docs`, `screen-claims`): `# tests 25`, `# pass 25`, `# fail 0`
- web (`site-pages`, `me/privacy`): `Test Files  8 passed (8)`, `Tests  34 passed (34)`
- phone (`me`, `settings`): `Test Files  10 passed (10)`, `Tests  207 passed (207)`
- web type check: exit 0. Lint of the changed web files and of the site's pages and tests: exit 0

Not run: the full suite, the API tests (no API file changed), a browser walk, a real phone, a web production build, the restore and deletion-list scripts.

## Still true, and not a fault of this repair

- The name and notes in an approval are still kept. The words now say so. Clearing them needs a migration and is Nilay's call.
- A website claim that nobody decides never ends, so its 7 years never start.
- If the website's forms are stored by its host and not in our database, our nightly clean-up does not reach them.

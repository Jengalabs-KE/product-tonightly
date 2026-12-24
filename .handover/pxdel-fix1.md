# pxdel-fix1: the delete-account words say what is really kept

Status: finished

Model: the one the brief named (left out here because the repository keeps AI names out). Effort: medium.

Base: `claude/pxdel-delete-account-kqzteb` at `1acb5288c`, with `origin/main` at `9da3f1079` in it (still the newest at the end).
Check answered: `.review/pxdel-chk.md` on `claude/pxdel-chk-review-5udgs9` (2 majors, 5 minors).

## Founder said

Nothing typed in this session.

## What changed

Words and tests only. Nothing in `docs/legal`, no migration, no change to what deletion does.

| Finding | Now | Where |
|---|---|---|
| Major 1, approvals | An approval is kept as it was shown, 7 years, with the account's random ID. For a table booking that can include the name and notes. "What Plansy did for you" is its own line | delete page (website and web app); app notice, text and one new table row |
| Major 2, venue claims | Only claims made in the account: role, link and random ID, no name, 7 years after the claim ends. A claim from the website's form is not tied to an account and stays; email us to have it deleted | delete page (website and web app) |
| Major 2, one keep time | The website notice said "while the listing is on Plansy". It now says until the claim ends, and 7 years after that, which is what the nightly clean-up does. The contact line (12 months) is unchanged. Events have their own line, with the old words | `apps/site/src/pages/privacy/index.astro` |
| Minor 3 | A crew's name added, "as long as the plan or crew is kept" | delete page, app notice |
| Minor 4 | The deletion list: 45 days | delete page |
| Minor 5 | "We also keep some records, such as ...", with a link to the delete page's list | app notice |
| Minor 6 | Not changed: it is in `docs/legal`, for the advocate | |
| Minor 7 | Two database tests | `supabase/tests/012_deletion_test.sql` |

The new table row has the same `role` and `data-label` attributes as the others.

The two database tests run the real nightly job on a made-up account:

- "a claim made in the account keeps the role, link and account ID, no name; a website claim is not touched"
- "what they approved stays as it was shown, name and notes included, though the booking has neither"

Each was seen to fail when its data was changed by hand after the job (approval details emptied; website claim ended). If either fails later, the comment there names the pages to change.

## Tests run

    site  app-privacy, legal-docs, screen-claims   # tests 25   # pass 25   # fail 0
    web   site-pages, me/privacy                   Test Files  8 passed (8)   Tests  34 passed (34)
    database, fresh, all migrations and the seed:
      012_deletion_test                            51 ok, 0 not ok, 0 errors
      007_site_forms_test                          37 ok, 0 not ok, 0 errors
      003_plans_bookings_payments_test             97 ok, 0 not ok, 0 errors

- Web type check: exit 0. `astro check`: 0 errors, 0 warnings, 0 hints. Lint of the changed web files and of the site's pages and tests: clean.
- Not run: the full suite, phone tests (no phone file changed), a browser walk, a web production build.

## Done when

The brief has no "done when" list. Its tasks, one by one:

- Both majors closed: yes, in words.
- The two database tests of minor 7: yes.
- Minors 3, 4 and 5: yes.
- `docs/legal` and what deletion does: not changed.
- `role` and `data-label` kept on table cells: yes, tested.
- No steps that repeat an open fault: none here.

## Known limits

- The words now tell the truth about approvals; the name and notes are still kept. Clearing them at deletion needs a migration and is Nilay's call.
- A website claim that nobody decides has no end date, so its 7 years do not start. The notice's words cover this ("until the claim ends"), but someone has to close old claims.
- When the website stores its forms with its host instead of our database, the host's own copy is not covered by the nightly clean-up. Not checked here.
- The website notice's version date was already 24 December 2026, the day of this change, so it was not moved. If the earlier words went live that day, move `CONSENT_VERSION`.
- The short delete screens (web and phone) still say "such as" and do not name approvals or claims. They were not in the findings.

## What is left

- A second check round.
- For the advocate: `docs/legal/19` rows 11 and 38 (minor 6). Row 26 says a claim keeps the claimant's name; that is so only for a claim from the website's form.
- The branch name starts with a vendor name; rename it when landing.

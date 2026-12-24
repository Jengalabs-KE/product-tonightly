# pxdel-chk2: hand-over

Status: finished

Model: the one the brief named (left out here because the repository keeps AI names out). Effort: high.

## What this was

Check round 2 of the account-deletion words: `pxdel-fix1-7qum2v` at `aceeb978d`, on a local merge with `origin/main` at `9da3f1079`. The merge was clean and was not pushed. The report is `.review/pxdel-chk2.md`.

**Result: clean. 0 blockers, 0 majors, 3 minors.** Both majors of round 1 are closed.

## Founder said

Nothing typed in this session.

## What changed

Only `.review/pxdel-chk2.md` and this file. Nothing was fixed.

## Tests run

    database, fresh, all 163 migrations (ok / not ok / errors)
      012_deletion                   51 / 0 / 0   (the two new tests are 24 and 25)
      007_site_forms                 37 / 0 / 0
      003_plans_bookings_payments    97 / 0 / 0
      006_data_rights_retention      70 / 0 / 0
      001_coverage                 1929 / 0 / 0
      pf37a_account_deletion         37 / 0 / 0
      pt3a_deletion_list             23 / 0 / 0
      pxleftshare_parts_stay         23 / 0 / 0
      pxneworg_new_organiser         10 / 0 / 0
      pxeight_kept_photos            25 / 0 / 0
    site    # tests 25   # pass 25   # fail 0
    web     Test Files  8 passed (8)     Tests  34 passed (34)
    phone   Test Files  10 passed (10)   Tests  207 passed (207)

Web type check: exit 0. Lint of the changed web files and of the site's pages and tests: exit 0.

## Done when

The brief has no "done when" list. Its tasks, one by one:

- Are both majors closed: yes.
- Is each new or changed sentence true to what deletion does on main: yes, table in the report.
- Read only the repair and what it touches: yes.
- Tests of the changed files run, the two new database tests among them: yes. Each new test was also seen to fail when its data was changed.
- Nothing fixed: yes.
- Findings in `.review/pxdel-chk2.md`, without steps that repeat an open fault: yes.

## Known limits

- The deletion-list and restore scripts were read, not run. No browser walk, no real phone, no full suite, no web production build. API tests were not run: the repair changes no API file.

## What is left

- The repair can land. The three minors can wait: papers in venue claims (before the venue terms are final), "contact details" in the website notice, and the notice's version date.
- One question for whoever lands it: were the website notice's earlier words of 24 December ever live? If yes, move `CONSENT_VERSION`.
- Nilay's call, from round 1: clear approval records at deletion (needs a migration), or keep them and say so, as the words now do.
- For the advocate: `docs/legal/19` rows 11, 26 and 38 are behind.
- This branch's name and the repair's start with a vendor name. They were assigned; rename when landing.

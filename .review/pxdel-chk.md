Round: 1
Findings: 7
Blockers: 0
Majors: 2
Minors: 5
Tests: pass

Checked: `pxdel-delete-account-kqzteb` at `1acb5288c`, merged locally with `origin/main` at `9da3f1079`. The merge was clean and was not pushed. Both were still the newest at the end.
Reviewer: a fresh session that did not write the change. Made-up data only. No text in `docs/legal` was changed.

**Verdict: fix needed.** Two of the new lines on the delete page say less than what is kept. One of them is also in the app notice. Every other changed sentence is true.

This repository is public, so the findings say which line and what to change, and leave out how to see it.

## Majors

1. **[major] What stays of an approval.** `apps/site/src/pages/delete-account/index.astro:65`, `apps/web/app/(consumer)/delete-account/page.tsx:71`, `apps/site/src/pages/privacy/app.astro:276`. The line names only the account's random ID. An approval of a table booking is kept as it was shown, and that can hold more about the person (`docs/legal/19`, row 37; `private.delete_account` does not touch `user_approvals`). It stands next to "booking records without your name or notes", so the two together mislead. Seen in a real run of the nightly job. Today only bookings at made-up venues make such a record. Fix: say what an approval record holds, or have the deletion clear it. The second is better and is Nilay's call; the table refuses changes today, so it needs a migration.
2. **[major] Venue claims.** `apps/site/src/pages/delete-account/index.astro:66`, `apps/web/app/(consumer)/delete-account/page.tsx:72`. The line fits neither kind of claim. A claim made signed in holds no typed name. A claim made on the website form has the name, but it is not tied to an account, so deleting an account neither ends it nor starts the 7 years. The website notice also gives another keep time for the same claims (`apps/site/src/pages/privacy/index.astro:89`). Fix: speak of claims made in the account only, without "the name you gave", and send people with a website claim to the email address. Then settle one keep time for both pages.

## Minors

3. **[minor] Things typed for others.** Same two pages, lines 67 and 73: "as long as their plan is kept". True for plan titles, notes and friends' names. A crew's name also stays when others are left in the crew, and that has no end date. Fix: add the crew's name, "as long as the crew is kept".
4. **[minor] Deletion list has no time.** Lines 68 and 74, under a heading that promises "for how long". The list is kept 45 days (`docs/runbooks/restore.md:159`). Fix: add it.
5. **[minor] The app notice still reads as a full list.** `apps/site/src/pages/privacy/app.astro:276`: "We keep a few records", then four items. It leaves out venue claims, the codes kept with Takes, the deletion list and bans, which the delete page now names. Fix: "such as", or a link to the delete page's list.
6. **[minor, old, for the advocate] `docs/legal/19` is behind.** Rows 11 and 38 still say the nightly clean-up of visit checks and Take codes has no schedule. It has one since `20261224020100`, so the page's "90 days" is right and the document is old. Not changed here.
7. **[minor, test] Two new lines are only checked as text.** The tests compare the pages with fixed words. No test ties lines 65 and 66 to what deletion leaves, which is how majors 1 and 2 passed. Fix: with the fix, one database test each.

## Every changed sentence against main

| Sentence | Where | True? | How checked |
|---|---|---|---|
| A shared plan nobody else can run is called off when the account goes | all five | Yes | `plans/organiser-gone.ts`; `pxneworg.test.ts` runs it, and the member hears |
| A party others answered stays, is called off if still to come, those coming are told | all five, parties on | Yes | `private.party_host_gone`; `b31` and `012` database tests. A past party is left as it was |
| The party sentence shows only with parties on | all five | Yes | website built both ways; web and phone tests |
| Things typed for others can stay in their plans | all five | Yes | `docs/legal/19` rows 13, 16, 36; columns only lose the link. See 3 |
| "We also keep some records, such as ..." | web and phone delete screens, phone waiting screen | Yes | it no longer claims to be all |
| "These are the main ones" | delete page, web and site | Yes | |
| What you approved, and what Plansy did: 7 years | delete page, app notice | **No** | time right, content not. Major 1 |
| A claim on a venue: 7 years after it ends | delete page | **No** | Major 2 |
| Random ID on a deletion list | delete page | Yes | `20261224020600`. No time given, see 4 |
| Kept Takes: a code of the phone and network, 90 days | delete page | Yes | `take_signals`; the 03:30 job deletes it |
| A restored backup: the account is deleted again before use | delete page, app notice | Yes | read in `restore.sh` step 7 and the runbook; list tested in the database, script not run |
| Album photos go with the account of the person who added them | app notice | Yes | row cascades, file queued; `pt41` test |

`20261224070800` (photos on kept Takes get a new name) makes no sentence untrue: the photos stay, and "no link to you" holds in public.

**Old claims that are gone, and rightly:** "We keep only what the law needs", "We keep only these", "We never restore them into use". None of the three is left on any web, phone or website screen.

**Unchanged sentences on the same screens** (signed out at once, 7 days, 14 days, new organiser now, what is deleted, the bill part, kept Takes): no untrue one found beyond the lines above.

## Tried on the merge

- A real booking through the app's routes, then the account deleted by the worker's own nightly job, then every table searched for what the person had typed. This is what showed major 1. The booking itself was cleared, as the page says.
- The website built with parties on and off: the party sentence appears on both pages only when on.
- The new tests on main's own source fail as the branch says: phone 3 of 3, web 5 of 13, site 1 of 16.

## Tests run

Changed files and their neighbours:

- phone (`me`, `settings`): `Test Files  10 passed (10)`, `Tests  207 passed (207)`
- web (`site-pages`, `me/privacy`): `Tests  34 passed (34)`
- site (all): `# tests 40`, `# pass 40`, `# fail 0`

Deletion itself, on fresh databases with all 163 migrations:

- database tests, 10 files (coverage, retention, deletion, kept photos, bill parts, new organiser, deletion list, album, parties): `Files=10, Tests=2231`, `Result: PASS`
- API `pxneworg`, `privacy`: `Test Files  2 passed (2)`, `Tests  24 passed (24)`
- API `pxleftshare`, `kept-photos`: `Test Files  2 passed (2)`, `Tests  14 passed (14)`

Typecheck of web and phone: no errors. Lint of the changed files on web, phone and site: clean.

Not run: the full suite, a real phone, a browser walk, a web production build, the restore scripts.

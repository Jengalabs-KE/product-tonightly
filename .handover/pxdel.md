# pxdel: delete-account words say what deletion does

Status: finished. Not reviewed yet.

Model: the one the brief named (left out here because the repository keeps AI names out). Effort: medium.

Base: `origin/main`, merged again at `9da3f1079` (phone table layout on the privacy pages). One conflict, the retention table: main's layout kept, with the new album row inside it.

## Founder said

Nothing typed in this session.

## What deletion does on main (read, not guessed)

- Asking: the account is marked to go in 7 days. Other sign-ins end, push addresses are removed, the asking phone keeps at most 30 minutes. Plans you organise get the next organiser at once (`plans/organiser-gone.ts`). The phone clears itself at sign-out (pxforget).
- The nightly job (`system.retention_sweep`): hands over again, then `private.delete_account` (latest: `20261224020400`), then the file queue. Photos on kept Takes move to new names (`20261224070800`).
- Triggers on the way: bill parts lose the name, also in bill messages in the chat (pxleftshare). Plansy's own lines lose the name (pxneworg). A host's party that is still to come is called off (`private.party_host_gone`). The ID goes on the deletion list (pt3a).

## Each statement against the code

"Before" is main. "Now" says what changed.

| Where | It says | What the code does | Before | Now |
|---|---|---|---|---|
| Web and phone delete screens, delete page, app notice | Signed out elsewhere at once; deleted after 7 days; sign in again to keep it | `modules/privacy/routes.ts` | right | kept |
| Website, app notice | Profile hidden at once | Views skip accounts with `deleted_at` set | right | kept |
| All | Done within 14 days | 7 days of grace, then the 03:00 job; `users_deletion_clock` refuses more than 13 | right | kept |
| Delete screens and pages | Deletes account, profile, votes, messages, saves, follows, contact matches, private answers, food needs, Tilly questions | Cascades, plus `delete_account` | right | kept |
| Delete screens and pages | Plans and crews you were alone in are deleted; link-only plans too | `delete_account`, "empty plans" and "empty crews" | right | kept |
| Delete screens and pages | Your organised plan gets a new organiser now; you don't get it back | `organiser-gone.ts` | right | kept |
| All | (nothing) | A plan nobody else may run is called off when the account goes (`handover.ts`) | **missing** | added |
| All | (nothing) | A party that others joined or answered stays, called off if still to come; those coming are told (`.review/pfgaps-c1.md` 3) | **missing** | added, only when `PARTIES` is on |
| Delete screens | Your part of a shared bill stays without your name | `private.keep_parts_of_bills`, chat message included | right | kept |
| Web and phone delete screens (also the phone's waiting screen) | "We keep only what the law needs: booking and payment records, consents, reports of abuse" | Also stays: notes and names typed for others (`pitches.pitched_by` is only set to null), approval records with the account ID, the deletion list, and more | **wrong** | "We also keep some records, such as ...", plus the typed-for-others sentence |
| Delete page (site and web) | "We keep only these" | As above, and a venue claim keeps the name 7 years; kept Takes keep a hashed device and network code 90 days (`take_signals`) | **wrong** | "These are the main ones", with five items added |
| Delete page (site and web) | Backups: "We never restore them into use" | They can be restored; `restore.sh` then deletes listed accounts again | **wrong** | says that |
| App notice | Shared album photos: kept until removed or the plan is deleted | Rows cascade with the account and files are queued | **wrong** | "or the account of the person who added them is deleted" |
| App notice | Records kept: consents, bookings, reports | Also approval and action records, 7 years; typed items stay | **incomplete** | added; backup sentence added |
| Delete screens and pages | Kept Takes: no name, profile photo or link to you; photos stay | pxeight | right in public; see `take_signals` above | pxeight's words kept |
| Delete screens and pages | Others' Takes off: deleted too | `private.hard_delete_takes` | right | kept |
| Delete page | Files deleted except photos in kept Takes | Folder delete, unposted photos, album cascade. A listed event keeps its poster | right, poster aside | kept |
| Delete page | Booking records 24 months without name or notes; payments 7; consents 7; reports 3 | `delete_account`, `retention_sweep` | right | kept |
| Delete page | Listed events stay without your contact details | `delete_account` | right | kept |
| Web `/privacy`, both Privacy screens, terms | "Delete your account. We remove it within 14 days" | As above | right | kept |
| Phone and web pending and signed-out notices | The date, "Keep my account", sign in to keep it | As above | right | kept |

The guest's "Delete my data" page is not an account deletion and was not changed.

## What changed

- `apps/web/app/(consumer)/me/privacy/`: `_parts/DataRights.tsx`, `_parts/PrivacyScreen.tsx`, `page.tsx`.
- `apps/web/app/(consumer)/delete-account/page.tsx` and `apps/site/src/pages/delete-account/index.astro` (same words).
- `apps/site/src/pages/privacy/app.astro`.
- `apps/mobile/src/features/settings/Data.tsx`.
- Tests: `deleteWords.test.tsx` (new, phone), `delete-scope.test.tsx`, `site-pages.test.tsx`, `apps/site/tests/app-privacy.test.ts`.
- The two web pages are now rendered on each request, so they read `PARTIES` as it is set, as the party pages do.

## Tests run

Only the changed files' tests and those beside them. The full suite was not run.

The new tests against main's source:

    mobile  deleteWords            Test Files  1 failed (1)    Tests  3 failed (3)
    web     delete-scope, site-pages   Test Files  2 failed (2)    Tests  5 failed | 8 passed (13)
    site    app-privacy            # tests 15   # pass 14   # fail 1

After the change:

    mobile  src/features/me, src/features/settings, phoneKeys   Test Files  11 passed (11)   Tests  218 passed (218)
    mobile  deleteWords, screens, reskin, phoneKeys (last edit)  Test Files  4 passed (4)     Tests  112 passed (112)
    web     delete-scope, site-pages, kept-takes, privacy, signed-out (after the merge)
                                                                Test Files  9 passed (9)     Tests  80 passed (80)
    site    app-privacy (after the merge)                       # tests 16   # pass 16   # fail 0

- Typecheck and lint for web, phone and site: 12 tasks, 12 successful. `astro check`: 0 errors, 0 warnings (after the merge too).
- The test "says the same words with parties on" passed on main: it is a guard. The parties-on sentence is checked on web and phone, and on the site by reading the source.
- Not run: database tests (no database code changed), browser tests, a web production build, the first-screen size check.

## Done when

- Each item has a test that failed first and passes now: yes for the words added or corrected on the screens and pages. The kept-Takes code bullet was written with its assertion; that test fails on main, but it was not run alone against it.
- Type check clean: yes.
- What only a real phone can show: below, not claimed.

## Only a real phone can show

- That the longer text on the delete screen and on the waiting screen reads well on a small phone, with large text too, and that the buttons are still reachable.
- That a screen reader reads it in order.

## Code should do more (listed, not built)

1. Clear what a person typed for others: suggestion notes, friends' names, plan titles and notes, plan history lines, crew names (`docs/legal/19`, rows 13, 16, 19, 35, 36; only the suggestion note's column was re-checked here).
2. An accepted event tip keeps its text, and a venue claim keeps the claimant's name (row 26).
3. A party host's party stays live for the 7 days of grace, with the host signed out. It is only called off when the account goes.
4. Takes stay public during the 7 days, although the profile is hidden.
5. Kept Takes keep their hashed device and network codes for up to 90 days. They could go with the account.
6. Deletion without the app is by email and by hand. There is no tool for it.

## For the advocate (`docs/legal`, not changed)

`01-privacy-notice.md`, section 8, "When you delete your account":

- Add: a plan nobody else can run is called off when the account goes.
- Add: a host's party that others joined or answered stays, called off if still to come.
- "bookings and payments audit rows (7 years)": bookings are 24 months, payment records 7 years.
- "revoke any Apple or Google sign-in link": neither sign-in exists yet.
- "Backups clear within [35] days": no number is settled. Say that a restore deletes the person again first.
- Add what stays: things typed for others; approval and action records with the account ID (7 years); a venue claim's name (7 years); the deletion list; hashed device and network codes on kept Takes (90 days); WhatsApp opt-outs; an accepted event tip's text.
- "no name or profile photo" for kept Takes: true in public. See the codes above.

Section 9, retention table: add shared album photos (removed, plan deleted, or account deleted) and the deletion list.

`19-tester-privacy-check.md`, section 6, line 2: both delete screens no longer say "We keep only what the law needs".

## Known limits

- The party sentence follows the `PARTIES` setting. A phone build needs `EXPO_PUBLIC_PARTIES=on` to show it. If parties are switched off after some were made, their hosts do not see it.
- The website reads `PARTIES` when it is built.
- The list of what stays says "main ones": it is not every table.
- The app notice's "Last updated" date already says 24 December 2026; its version mark was not changed.

## For the orchestrator

- The branch name starts with a vendor name, which `CLAUDE.md` does not allow. Rename it when landing.
- No shared file needs a line.
- Line for `STATUS.md`:

> pxdel: the delete-account words on web, phone and website now say when a shared plan or party is called off and no longer claim to list everything that is kept. Words only, no database change. Not reviewed. Open: the code leaves typed notes and names behind, and the privacy notice needs the advocate (`.handover/pxdel.md`).

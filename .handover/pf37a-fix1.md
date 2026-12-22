# pf37a-fix1: account deletion completeness, fix round

Status: finished
Model: opus, effort: medium
Built on the pf37a build branch, with `origin/main` at 37f86d51f merged in. Review answered: `.review/pf37a-r1.md` (copied here). This fix round is not reviewed yet.

## What changed, by finding

1. **[major] The unfinished bill stays readable: closed.** When the payer is gone and nothing newer replaces it, members and guests still get the bill. It has no number and no payer ID, and carries a new optional field, `payerGone: true`. Web and phone show it read-only, with who has paid, each part and "Start a new one". Nobody can mark, confirm or drop it. A Square up dropped by hand stays hidden, also if its payer goes later.
   - The database now records why a Square up was cancelled (new column `square_ups.payer_gone`). Without it, one dropped by hand could come back.
   - Guests cannot start a Square up (no route lets them). Their page says to ask someone in the plan to start a new one, with no button.
   - An older settled Square up does not hide a newer unfinished one: the newest is shown.
   - `status` stays `open` in the answer, so a phone build from before this change does not say "everyone is squared up".
2. **[minor] Account removed another way: closed.** A trigger on `square_ups` closes the Square up, clears the number and takes the ID out of the split. The others can still read it.
3. **[minor] Plan deleted: closed.** The same trigger closes the Square up and clears the number. Old rows are cleaned once by the migration.
4. **[minor] Last person who owes deletes their account: closed.** The Square up is settled and the number cleared when no member or guest share is owed or waiting.
5. **[minor] Cleared photos: closed.** Posting or editing a review with a photo that was already cleared is refused. The message names the photo and asks for it again. Photos already on the review never block an edit.
6. **[minor] The leave sheet: closed on web.** Both web leave sheets say that leaving closes the bill, when the person has an open one. The phone needs no change: it has no "leave the plan". The sheet the review names there is "Can't make it?", which keeps the person in the plan and the bill open.
7. **[minor] The number in the plan chat: not done, as briefed.** Chat messages stay when a payer leaves the plan.

The database work is in the same unlanded migration, `20261223100000_pf37a_01_account_deletion.sql`. No other pushed branch uses that number, except the pf37a build branch this one replaces.

## Tests run

Only the changed files' tests and those beside them. The full suite was not run.

- Database, 14 files (001, 003, 006, 009, 012, b30, crewlink_02, g2_review_fixes, pbp_good_for, pex_affinity, pf23, pf37a, ps204, pt41): `Files=14, Tests=2917` `Result: PASS`
- API (`wiring2`, `ps34-bill-split`, `worker`, `privacy`): `Test Files  4 passed (4)` `Tests  63 passed (63)`
- API takes (`photos`, `takes`, `photo-consent`, `moderation`): `Test Files  4 passed (4)` `Tests  87 passed (87)`
- Contracts, all: `Test Files  23 passed (23)` `Tests  328 passed (328)`
- Web (`night`, `(guest)`, `consumer/plan`), after the last merge: `Test Files  46 passed (46)` `Tests  897 passed (897)`
- Phone (`features/night`): `Test Files  9 passed (9)` `Tests  169 passed (169)`
- Typecheck: contracts, api, web and mobile exit 0. Web was run again after the last merge.
- Lint: clean on the changed files.
- First screen, after the last merge: `60 measured, 0 over 300.0 KB; biggest /plans/[id] at 295.7 KB`
- The migration's clean-up of old rows was run by hand on five made-up rows in a rolled-back transaction, with the expected result. It has no test file.

The database, API, contracts and phone tests ran before the last merge of `main`. That merge changed no API, phone app, contracts or database file. It did change shared web parts, so the web checks were run again.

## Done when

- Finding 1 fixed on web, phone and guest pages, with tests for members and guests: yes.
- One cancelled by hand stays hidden: yes, tested for members and guests.
- Minors 2, 3, 4, 5 and 6: closed, as above.
- Minor 7 left and said so: yes.
- Database, API, contracts, web and phone tests of the change, typecheck and first screen: yes.

## Known limits

- A new Square up starts from nothing: it can ask someone again who had already paid the person who left. The page says to check first.
- A Square up that got stuck the way finding 4 describes before this migration stays open. Only new cases are settled.
- Finding 4 is settled by the normal account deletion only, not when an account is removed another way.
- A cleared photo is known for 30 days. A form left open longer than that is not caught.
- `/plans/[id]` has 4.3 KB left before the 300 KB limit.
- The new screens were tested by automated tests only, not looked at in a browser or on a phone.

## What is left

- Review, then landing. The database change goes out before the API: the API reads the new column.
- `private.delete_account` and `private.storage_deletions_due` are replaced whole. If another branch also replaces either one, the later migration must carry both changes.
- `STATUS.md` is not edited here, to avoid a clash at landing.

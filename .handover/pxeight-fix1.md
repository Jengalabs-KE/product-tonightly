# pxeight-fix1: photos on kept Takes, and words that say who sees what

Base: `origin/main` at `5a4e8a718` (with stack-i). **Not finished: some tests have not run yet (below), and it is not checked.**

## What now holds

- **A Take kept after its author's account went stays as a former user's, photos included.** Each photo gets a random name of its own at once. The worker then moves the file and deletes the old one. Until the move is done the photo shows no link. It holds for Takes kept before today too.
- **If the store is down,** nothing is lost: the old file stays until the new one is there, and the next run tries again. A file counts as "not there" only when the store says so.
- **Only the author is told where a Take's photo is stored.** The app needs it to edit. Everyone else gets the short-lived link, as before.
- **The apps can read only the columns of a Take and its photos that they show.** A new column on these two tables is not readable by the apps until its migration grants it.
- **A backup counts and brings back a photo that is being moved.**
- **Words:** deleting an account says that photos in kept Takes stay (web, website, draft privacy notice). The venue claim says the first name becomes the account's name and where people see it. The privacy page says who can open a profile, and that vote totals in a small plan can show how a person voted.

## Database

One step: `20261224070800_pxeight_01_kept_photos.sql`. `070600` is stack-i's and `080000` is another branch's. Database first, then **API and worker together**: the worker moves the photos, and until it runs, photos on kept Takes show no picture.

## Tests

The Mac was very busy, so the rest runs elsewhere.

**Passed on this branch**

| What | Passed |
| --- | --- |
| Database, 11 test files: the new one, account deletion (012, pf37a, pt3a), column cover (001), Takes (004, pf18), data rights (006), place photos, takedowns, `pxleftshare` | 2457 |
| API: `kept-photos` (new) 5, `privacy` 13, `worker` 28, `place-photos` 8, `takedown-everywhere` 2 | 56 |
| Takes module: `photos` 5, `photo-consent` 8, `takes` 38 | 51 |

`privacy`, `worker` and the others ran before the last small change to `src/lib/providers.ts`; `kept-photos` ran after it. After that only comments, test names and notes changed. All new tests failed on the old code first: 4 in the API and 1 for the store, 4 on the web, and the database file.

**Not run yet**

- API: `test/contract/wiring2.test.ts` ("upload links", its expectation was changed), `test/contract/album.test.ts` (it uses the store's read), Takes module `social`, and the type check.
- Web: all, with the three changed or new files (`kept-takes`, `privacy-screen`, `claim-name`), and the type check. They have only run on the old code.
- Phone: `src/features/takes` and the type check. Website: `tests/app-privacy.test.ts`.
- `infra/monitoring` backup test: one column was added to the list in both scripts.

**One older test expects something else now:** `wiring2.test.ts`, "deleting the account removes photos never posted", with keep my reviews on. It expected the posted photo's file to stay where it was. The file now moves to its new name and the old one goes, so the test checks that the photo is there under the new name.

## Left open

- "Plans you're in" in the privacy settings: what the choice should do, or whether it goes, is a product decision.
- The draft privacy notice is still a draft for the lawyer.

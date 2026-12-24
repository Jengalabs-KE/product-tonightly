# pwalk12: walk 12 of 16, phone app, Me and all settings

Status: finished

Ran as: the model and the effort (high) named in the brief. No helpers were used.

Commit walked: `7debf0ce3f0a9b51eb15a460d718582e29dbda85` (oracle/stack-1224d), from start to end.

Report: `.review/pwalk12-r1.md`, pictures in `.review/pwalk12/`.

Blockers: 0, Majors: 6, Minors: 15. Rows walked: 9 of 9. To walk again: 6.

## Needs an answer

One major is a privacy fault on `settings delete`. The report says only "privacy fault, details held back". **Please name a private way to pass on the rest.** It was seen twice, with two people.

## Done when

- Every row has a result: yes, 9 of 9.
- Each row not walked has its reason: no row was left out. Parts of a row that only a real phone can prove are named in the table.
- The counts at the top agree with the table: yes. Majors A to F and minors 1 to 15 each stand in the table; C and minor 5 stand in two rows and are counted once.
- Every process and database that was started is stopped: yes. The app server, the job worker, the browser, the local database (its data was removed) and Docker.

## Set-up lines that were wrong or missing

- All eight required parts are in the walked commit. None of pxanyage, pxrefresh, pxdel, pxneworg and pfgapm is.
- `pnpm db:start` failed the first time with "network supabase_network_tonightly not found", as the brief warned. The network was made by hand with the localhost bind and the script was not changed. Parts of the local stack that the walk does not need were left out with `-x`.
- `WEB_TEST_DB=tonightly_mobile_test pnpm --filter @tonightly/web e2e:db` also builds the database, so no separate step is needed. It took about 25 seconds.
- The seed file has no command of its own. It was called from a small script outside the repository, for one person.
- The job worker does not send notifications, so "no push without a yes" was read in the code and not seen.
- Sign-in codes: a second code for the same number within 30 seconds is refused.

## Known limits

- The web build cannot save the data copy, use contacts or the microphone, or get a push.
- "Your Takes" and "Groups" going stale (major A) was read in the code; only "Want to go" was walked.
- Major D was seen in full with one person. The second person showed the empty page, but nothing was held on the server for them.
- Major E: the 30 minutes were passed by SQL, not by waiting.
- Unblocking could not be tried: nobody can be blocked yet.
- The branch name was given to this session. The rule in `CLAUDE.md` asks for another form; the orchestrator may want to rename it when landing.
- The brief says this repository is public and `CLAUDE.md` says private. The stricter one was followed.

## What is left

- The private details of major F.
- One short closing walk of the six rows of table B after pxanyage, pxrefresh, pxdel, pxneworg and pfgapm.

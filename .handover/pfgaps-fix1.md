# pfgaps-fix1: totals before your own vote, and the delete-account words

Status: finished

Run as: the model named on the brief's Model line, effort as briefed (medium). No helpers or sub-sessions. Model and vendor names are not written into repo files.

## What changed

**Major 1: delete-account words. Words only; deletion does what it did.**
- Web: "Plans with other members stay for them, with no organiser. Plans where everyone else only used the link are deleted." The phone app and the site's delete-account page say the same about which plans stay and go.
- **Nilay's choice:** keeping guests' plans instead is possible (one more condition in `private.delete_account`, leaving a plan with no organiser). It was not done.

**Major 2: no counts while the plan is open and you have no vote.** This includes an organiser who has not voted.
- API (`planTotals`): empty `pitches`, `voters: 0`.
- Totals view: no rows. New migration `20261222160000_pfgaps_01_totals_after_own_vote.sql`, dated after main's latest (`20261222150000`).
- Live broadcast: while open it carries only the plan id (plus `hidden`). The phone app then asks the API. Phone apps built before this ignore the event and catch up on their 60-second poll.
- Screens that would now say "0 voted" or "0 people have voted" say nothing about the count instead (web lock panel; phone vote screen and lock sheet).
- Once decided, everyone in the plan gets the counts as before. Apply the migration with or before the new API.

**Minors taken**
- 3: the web treats only locked, booking, booked and happened as decided, so an expired plan shows no totals to someone who never voted.
- 5: the live web privacy page says when totals show.
- 6: the "once you've voted" note is gone when votes are hidden or the plan is decided.
- 10: the web words say what is kept (and the phone's form now says it too).
- 11: the empty test is deleted.

Tests that expected the old totals behaviour were updated: four API tests now read totals as someone who has voted, and two database tests (003, 015) now expect none before a vote. Seven web snapshots lost the totals note on decided plans, and nothing else.

## Minors not taken, for STATUS.md

- 4: the organiser's "Hide votes" switch still says "You still see them" and "everyone sees the counts as votes come in". Both are now wrong until you have voted.
- 7: the API sends totals after the decision to guests who never voted, but no guest screen shows them; a guest not yet approved gets them too.
- 8: a vote on a place later withdrawn still counts as "voted" (screens, guest API and now the members' API).
- 9: a booking waiting for the organiser's OK still shows "Booked it? Save it here".
- 12: the guest contract comments do not say the link alone gets no totals; one still states the old rule.

## Known limits (found while fixing, not changed)

- **With "open voting" on, a member who has not voted can still read who voted what** (`openVotes`, and the `votes` table through the data API), so they can count it. This is outside the three places in the brief. Someone should decide it before the test group.
- The plan view still names the leading place and runner-up to a member who has not voted (no counts), unless votes are hidden.
- The site's app privacy notice (`apps/site/src/pages/privacy/app.astro`) still says "Everyone sees live vote totals" and that plans you organised are deleted. The gaps listed in `.handover/pfgaps.md` for the draft notice stand. Not edited: legal text.
- A voter's live totals now need one API read per event.
- `STATUS.md` was not edited, except to keep both sides of one merge conflict with main.
- The branch assigned to this session has the AI vendor's name in it, which `CLAUDE.md` does not allow. I pushed only to it, as told. Land the commits without that name.
- The three commits this work started from are unchanged.

## Tests

Local database (local Supabase stack and the isolated API test database), no GitHub Actions. Each major's new test was seen failing before its fix: API `vote-totals-own-vote` 2 of its tests failed, web `delete-scope` 2 failed. The new screen and phone tests were also seen failing first.

After the last merge that brought code:

```
database (supabase test db)   Files=63, Tests=5336, Result: PASS
api, all                      Test Files 1 failed | 120 passed (121)   Tests 1 failed | 1370 passed | 10 expected fail (1381)
api, the failed file alone    Test Files 1 passed (1)                  Tests 17 passed (17)
web, all                      Test Files 98 passed (98)                Tests 1732 passed (1732)
mobile, all                   Test Files 104 passed (104)              Tests 1703 passed | 2 skipped (1705)
contracts, all                Test Files 20 passed (20)                Tests 282 passed (282)
typecheck                     contracts, api, web, mobile: no errors; site (astro check): 0 errors (before the merges)
eslint                        changed .ts and .tsx files: no errors
```

The one API failure was a sign-in code rate-limit test (`test/auth/security-t9.test.ts`), in code this branch does not touch. It passed alone. My guess is the run crossed the hour, where the limit window resets; I did not prove it.

A last merge of main brought documents only; tests were not run again after it.

Not run: browser tests, a real phone, a live site. No screenshots. No test with a real Realtime socket.

## Done when

| Item | Met? |
| --- | --- |
| Major 1 has a failing-then-passing test | Yes (`delete-scope.test.tsx`) |
| Major 2 has a failing-then-passing test | Yes (`vote-totals-own-vote.test.ts`: API, view, broadcast) |
| The branch contains origin/main and merges cleanly | Yes, as of the last fetch before this file was pushed |

## What is left

- Land the branch; apply the migration with the API.
- Decide: open voting before your own vote; keeping guests' plans when the organiser deletes (Nilay).
- Minors 4, 7, 8, 9 and 12.

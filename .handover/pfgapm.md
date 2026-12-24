# pfgapm: small gaps in the vote rule (pfgaps minors 1, 4, 5, 6)

Status: finished

Run as: the model named on the brief's Model line, effort medium as briefed (model names are not written into repo files). No helpers or sub-sessions. Started from origin/main at f2e09489a.

## What changed (one commit per item)

- **6. Ended with no decision.** A plan cancelled or expired now gives no counts to someone who never voted: the API (`planTotals`), the data view and the live broadcast. New migration `20261224090100_pfgapm_01_totals_ended_without_decision.sql` (it was `20261224090000` on its own branch; renumbered in stack-n).
- **1. Phone.** After your first vote the vote screen says "Loading the totals…" until they arrive, not "0 In · 0 Maybe · 0 Pass". While a vote waits to send, or the totals could not be read, it shows no count line (the screen already says why). The phone test's pretend API now holds counts back before your vote, as the real one does.
- **4. "Hide votes" notes (phone and web).** On: "The crew sees no counts until the vote closes. You see them once you've voted." Off: "People see the counts once they've voted." The social picture P8 quoted the old words, so its two images, caption, alt text, the pack and the calendar changed with it.
- **5. Old "3 voters" words.** Plan README, the test title, the walk and Maestro comments, the message guide and the content calendar (P7 proof).
- **3. Delete-account words: left out.** Task pxdel owns them (note of 24 Dec 09:20).
- **2. Open voting: not touched.** It is Nilay's decision.

## Privacy notice draft: what is wrong (`docs/legal/01-privacy-notice.md`, not changed)

1. Line 116: "Everyone in the plan sees live vote totals". Totals show after your own vote, or to everyone once the plan is decided.
2. Line 149: "you are signed out at once". Other devices are; the one asking stays signed in (`apps/api/src/modules/privacy/routes.ts`, the session update keeps its own id).
3. Line 149: "revoke any Apple or Google sign-in link". No code does this. Both sign-ins are off (also row 14 of `docs/legal/19-tester-privacy-check.md`).
4. Line 91: "data we buy". DECISIONS #46 says no paid data (also row 16 of the same file).

Rows 13 and 15 of that file (location rounding, app-use events) also concern the notice. I did not re-check them.

## Tests run

Only files changed and those beside them. Database tests ran on a local database built from all migrations.

```
api       vote-totals-own-vote, plan-rules, plans-seats-hidden-votes,
          plans-lifecycle, integration/plan-flow                Test Files 5 passed (5)    Tests 72 passed (72)
database  003, 015, g2, pt36_pt39                               Files=4, Tests=296, Result: PASS
mobile    src/features/plan                                     Test Files 16 passed (16)  Tests 236 passed | 2 skipped (238)
mobile    screens, seats (again, after items 4 and 5)           Test Files 2 passed (2)    Tests 52 passed (52)
web       src/consumer/plan                                     Test Files 33 passed (33)  Tests 696 passed (696)
brand     python3 brand/social/check.py                         All checks passed.
typecheck api, contracts, mobile, web                           no errors
eslint    changed code                                          no errors
```

Each fix's new test failed before the fix (item 6: 2 tests; item 1: 1; item 4: 3). 16 web snapshots were updated; they differ only by the new words. Item 5 is words only, checked by search:

```
git grep -n -i -E 'from 3 voters|once 3 people|3 voters|three voters|live totals only|totals show after you vote' -- apps packages brand docs/marketing
(no matches)
```

Not run: the rest of the suites, a real phone, a live site. No GitHub Actions, no deploy.

## Done when

- 1: test `says the totals are loading after your vote` (screens.test.tsx).
- 3: left out, as told.
- 4: tests in `seats.test.tsx` and `hide-votes-words.test.tsx`; no "You still see them" or "as votes come in" left in apps, packages, brand or docs.
- 5: the search above.
- 6: two tests in `vote-totals-own-vote.test.ts` (cancelled, expired).

## Known limits

- The new migration must be applied where the app runs.
- A plan cancelled **after** a decision now gives no counts to someone who never voted either. The phone and web screens already hid them.
- `docs/marketing/posts/POSTS.md` was edited by hand to match `posts.json`, and `brand/social/manifest.json` for the two P8 pictures; only P8 was drawn again.

## What is left

- Number 2 (open voting): Nilay.
- Delete-account words: pxdel.
- Privacy notice: Nilay or the advocate.

## Line for STATUS.md

24 Dec: pfgapm closed pfgaps minors 1, 4, 5 and 6 (loading totals on the phone, hide-votes notes, old 3-voter words, no counts on plans ended with no decision; one new migration). Open: open voting (Nilay), delete-account words (pxdel), the privacy notice draft. See `.handover/pfgapm.md`.

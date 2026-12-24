Round: 1
Blockers: 0
Majors: 2 (1 from a branch, 1 on the phone that no branch was asked to fix)
Minors: 3
Tests: fail

Reviewed: the four branches below, merged with `origin/main` at `232fbb6a3`. The merge is on `claude/pwfix-chk-m-3522q1` at `63915acb5`.
Reviewer: a fresh session that built none of it. Nothing in the product was changed here.

**The food-needs blocker is closed on web and phone. Every major these branches were given is closed on the web.** The tests fail for one reason: two API test files were not made ready for parties being off. The product is right in both cases.

## Count per branch

| Branch | Blockers | Majors | Minors |
|---|---|---|---|
| `pwfix-mepage` | 0 | 0 | 0 |
| `pwfix-seentakes` | 0 | 0 | 0 |
| `pwfix-activity-bugs-b-c` | 0 | 0 | 1 |
| `party-off-setting` | 0 | 1 | 1 |
| On the phone, outside all four briefs | 0 | 1 | 1 |

## Clashes

None. All four branches start at `232fbb6a3` and merged with no conflict. Only one file was changed by two of them: `apps/web/src/consumer/me/Me.tsx` (`pwfix-mepage` and `pwfix-seentakes`, different lines). Both changes are in the merge.

## Findings

1. **[major, `party-off-setting`] Six API tests fail once this branch is in.**
   - `apps/api/test/auth/security-t9.test.ts`, 5 of 33. It uses party links, and parties are now off by default. It passes 33 of 33 on `origin/main`, and 33 of 33 on the merge with parties on. **Fix:** `parties: true` in `testEnv` at lines 18 and 391, as the branch already did in `link-crowd.test.ts`.
   - `apps/api/test/parties/off.test.ts:154`, 1 of 20. The sender takes 100 notices at a time. After other test files have run, more than 100 older ones wait in the shared test database, so the test's own notice is not reached. It passes 20 of 20 on a clean database. **Fix:** clear the waiting notices first, or drain until the test's own notice is decided.
   - Why major: the full API suite is red, and five of the six guard the limit on guessing links.
2. **[major, phone, not from a branch] The phone has the same privacy fault that was fixed on the web's new Take page.** `apps/mobile/src/features/takes/Composer.tsx:33`. What the phone says about who sees a new Take does not match the person's setting. The web's words (`whoSeesLine` and `postedLine` in `apps/web/app/(consumer)/takes/_lib/compose.ts`) are the ones to use. `pwfix-seentakes` was web only and listed this as left.
3. [minor, `party-off-setting`] With parties off, `/party/<code>` is a real 404, but its page source still describes its picture as "A Plansy party invite" (`apps/web/app/(guest)/party/[code]/opengraph-image.tsx:9`). The hand-over says the link card does not speak of a party. The picture itself answers 404.
4. [minor, `pwfix-activity`] The walk-in notices now open the plan. Their words still say "These places take walk-ins" and "Walk-in places are on the plan", and the plan has no such list. The branch says so itself. New words or a list: to be decided.
5. [minor, phone, not from a branch] The phone's Seen pages still promise nights out (`apps/mobile/src/features/seen/Feed.tsx`, `Invite.tsx`). This is fault I, fixed on the web only.

## The checks asked for

"Browser" means the built web app at 393 x 852, with the real API, database and photo store, and made-up people.

| Check | Result |
|---|---|
| **A (blocker)**, web | **Closed.** Browser: nuts, shellfish and vegan were saved and shown ticked. Adding Halal kept all of them on the server. Unticking the nut allergy removed only that. |
| **A**, phone | **Closed.** The phone's own merge, against the real API: adding Halal kept everything. The screen tests for both repaired places pass. Not tried on a real phone. |
| **B** Show more | **Closed.** 75 items in three pages, none missed or repeated. Browser: the rest loads. |
| **C** Walk-in notice | **Closed.** Browser: it opens the plan. Every kind of notice has a screen on web and phone. |
| **D** Unfollow | **Closed.** Browser: the follow is gone from the server, and Follow is offered again. |
| **E** Empty name or handle | **Closed.** Browser: an empty name is refused with no "Saved.", and the old one is there after a reload. The handle was checked by its test only. |
| **F** Unknown answers | **Closed.** Browser: no consent switch shows while the answers can't load. Try again brings all seven back. |
| **G** Want to go | **Closed.** Browser: the saved place is listed and opens. The dead Groups row is gone. |
| **H** Take for friends | **Closed.** See below. |
| **I** Nights out promised | **Closed on the web** (words only, as meant). Phone: finding 5. |
| **J** Privacy fault, details held back | **Closed on the web** for the fault found. The walker should still confirm it is the same one. Phone: finding 2. |
| Party blocker and six majors | **Closed off, not repaired**, as that branch says. They come back if parties are switched on. |

### Who can open a new Take, its photo and its comments

Asked of the real API, through the web's own loaders, for each setting.

| Setting | Writer | Friend (both follow) | Follows one way, either way | Stranger, web guest, visitor, moderator | Blocked, signed in |
|---|---|---|---|---|---|
| Everyone (the default) | yes | yes | yes | yes | no |
| Friends | yes | yes | no | no | no |
| Only me | yes | no | no | no | no |

- The place's list and the writer's own page follow the same table.
- Browser, with a real photo: the friends-only Take and its photo open for the writer and the friend. A one-way follower and a visitor get "We can't find that page", and the photo's address answers 404.
- The photo is now sent as "private, no-store", so no copy is kept.
- The web page says who will see the Take before and after posting, and both match the table. A Take that is not for everyone still counts in the place's number of Takes, without a name. The page says that too.

### Parties off, the default

- Server: all party routes answer 404 for the host, a guest and a signed-out person, and nothing is written (`off.test.ts`).
- 19 other addresses were tried as the host, a guest and a member: plan lists, Today, Activity, search, plan links, joining, and other spellings of a plan's address. None showed the party.
- Web: `/party/new`, `/party/<code>` and its picture are real 404s. No link or words lead to parties from the home page, Today, Plans, New plan, Activity, Me, Explore, Seen or Takes.
- Phone: its tests pass. Each party address is the "can't find" page.
- Plans: every plan test in the API suite passes, so plan pages and routes behave as before.

## Tests run on the merge

| What | Result |
|---|---|
| API, whole suite on a real database, in three parts | `Tests  732 passed \| 1 expected fail (733)`; `Tests  1 failed \| 751 passed \| 9 expected fail (761)`; `Tests  5 failed \| 722 passed (727)` |
| API, Takes and Seen, on a database | `Tests  143 passed (143)`; `Tests  20 passed (20)` |
| Notices, on a database | `Test Files  8 passed (8)`, `Tests  117 passed (117)` |
| Notices, without a database | `Test Files  17 passed (17)`, `Tests  287 passed (287)` |
| Contracts | `Test Files  28 passed (28)`, `Tests  364 passed (364)` |
| Web: Me, Takes, Seen, guest pages, consumer tests | `Test Files  85 passed (85)`, `Tests  1044 passed (1044)` |
| Phone: me, onboarding, settings, party, feedback, activity, shell | `Test Files  47 passed (47)`, `Tests  683 passed (683)` |
| Website | `# pass 27`, `# fail 0` |
| Type checks: API, notices, contracts, web, phone, website | no errors |
| Lint on the changed files: web, phone, API, notices, contracts | clean |
| First screens | `First screens: 63 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 297.2 KB.` |

## Not checked

- A real phone. The phone was checked by its tests and by its own code against the real API.
- The rest of the web and phone test suites, 1440 px and the dark theme.
- With parties on, only the party tests and `security-t9` were run.

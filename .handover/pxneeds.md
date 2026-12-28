# pxneeds: food needs and the terms at sign-up

Status: finished
Ran as: the model the brief set, medium effort (the name is left out, repo rule 8).
Branch: the one this session was given, from main of 28 Dec 2026. No database step. No switch changed. WhatsApp and booking stay off.

## Rows of docs/OPEN-ITEMS.md

| Row | Result | Test |
| --- | --- | --- |
| pxagreed #2, stopped at the name step | closed, phone and web | `termsRecord`, `terms-record`: "someone stopped at the name step" |
| pxagreed #3, account waiting to be deleted | closed, phone and web | the same files: "an account waiting to be deleted" |
| pxagreed #4, full account on a plan link | closed (web; party links use the same step) | `link-terms` |
| Taste page, Next with nothing picked | closed | `twoPeople`: "Next on the taste page with nothing picked…" |
| A tap not yet saved can be forgotten | closed | `needsKept`: "a need tapped but not saved, on an account with a yes and nothing saved yet…" |
| Older build loses diet and faith choices | closed | `people`: "cannot take away a diet or a faith choice…" |
| Older build says saved when an allergy was not removed | closed | `people`: "cannot take away an allergy… and is told it is not saved" |
| needsAnyOrder does not cover every item | closed | the test itself |
| "saves the first name" red now and then | closed | the test itself |
| Place page M3-13 red now and then | closed | the test itself |
| Older build can save nut allergy or gluten-free unread | **left** | see below |
| Older Privacy page can't take off what sign-up has no button for | **left** | see below |
| After a restart, taking off "Nut allergy" takes off an earlier peanut allergy | **left** | see below |
| pxagreed #5, #6 | **left**, notes, as the brief says | |

### Why three food rows stay
- **Older build, a need that has a button.** A save made without reading the account and a real removal send exactly the same thing. An allergy that somebody takes off must go, so the API can't refuse it.
- **Older Privacy page, a fact with no button in sign-up.** The same reason, the other way round: it is refused, so nothing is lost. The page now says it is not saved. A newer build or the web can take it off.
- **Nut allergy after a restart.** While the app runs, it works. After a restart nothing says which was there first. **For the owner, one of three:** keep a health fact on the phone (a test forbids that today), add a database step, or ask the person on the page. Until then it stays as it is.

## What changed
- **Terms.** The API's sign-in answer says whether there is a record. The name step now goes by that, not by an old copy kept on the device. An account waiting to be deleted is asked after "Keep my account", because the API takes nothing before that. On a plan or party link the step comes right after the code. Same words, same call. A tick is recorded only when the person made it.
- **Food needs, phone.** `Needs.tsx` keeps a tap when the account has a yes and nothing saved. `Taste.tsx` checks the person before and after the save.
- **API, `putMySensitive`.** A save from an older build that leaves out a fact it has no button for is refused whole (409). Before, the allergy was quietly put back and the build said "saved"; a diet or faith choice was lost. When such a page is opened again it reads the account, and its next save goes through. Today's builds are not touched: they say what their save is based on.
- **The two tests that failed now and then.** One cause for both. A drawn button answers a touch one turn later; on a busy machine the test touched it before that and the touch was lost. Shown by making that turn late on purpose: both red every time before, both green after. `wired()` (shell tests) runs that turn first. The app is not at fault: no person is that fast.

## Older tests changed (no check weakened)
- `people` (API): "an older build cannot take away an allergy…" expected a quiet repair with "saved". It is now three tests that expect the refusal and that nothing is lost.
- `pf27fix` (phone), `signed-out` (web): the made-up API now says a new account has no terms record, as the real one does.
- `age-declared`, `one-account`, `pf27fix` (web): "terms accepted" was an empty copy. That is what an old build leaves, and it no longer counts, so it is now a real accepted answer. Every check in these files is as it was.
- `needsAnyOrder`: checks diet and faith choices too, all five needs, and facts added to them on another phone.

## New tests red without their change
The old sources were put back for one run, then restored:
- Phone: `Tests  7 failed | 42 passed (49)`
- Web: `Tests  8 failed | 15 passed (23)`
- API: `Tests  2 failed | 13 passed (15)`

The new tests that stayed green there guard what must not change: who is not asked, and a real removal on today's build. For `needsAnyOrder` a fault that loses diets was planted: the old test `12 passed (12)`, the new one 12 failed.

## Tests run (all on this container, final code)
| What | Count |
| --- | --- |
| Phone, onboarding | `Test Files  17 passed (17)`, `Tests  228 passed (228)` |
| Phone, place and shell | `Test Files  39 passed (39)`, `Tests  543 passed (543)` |
| Web, sign-in and the rest of `src/consumer/test` | `Test Files  35 passed (35)`, `Tests  506 passed (506)` |
| Web, guest pages and Me | `Test Files  57 passed (57)`, `Tests  530 passed (530)` |
| API with a database: users, auth, privacy, consents, terms, food facts, route table, coverage, cost map | `Test Files  22 passed (22)`, `Tests  307 passed (307)` |
| Cost map, services | agents `61 passed (61)`; notify, whatsapp, payments, trust `1 passed (1)` each |
| "saves the first name", 20 runs with other work running | 20 times `Tests  1 passed \| 45 skipped (46)` |
| M3-13 (place and event), 20 runs with other work running | 20 times `Tests  2 passed \| 7 skipped (9)` |
| needsAnyOrder, 300 more orders | `Tests  10 passed \| 30 skipped (40)`, three times |
| Types: api, mobile, web | clean |
| Lint: web `app` and `src`; the changed files of api and mobile | clean |
| Largest web page | before 299.3 KB, after 299.3 KB of 300 (67 pages, 0 over) |

Before the mend "saves the first name" failed 2 of 8 under load. M3-13 did not fail by itself in 23 runs here; it did every time with the late turn.

Not run: the whole phone, web and API suites, and browser tests. Nothing was tried on a real phone.

## New or changed words, for the owner
1. New, only on older phone builds: "Not saved. Your account holds a food need that this version of the app can't take off. Go back and open this page again, or update the app."
2. No new words for the terms. The words of sign-in now also show on plan and party links and after "Keep my account": "Welcome back, (name).", "One thing before you go on.", "I agree to the terms of use.", "Next", "Use another number".

## Known limits
- Somebody who agrees on another device between signing in and "Keep my account" can be asked a second time.
- The sign-in on the venue pages does not ask for the terms. It was not in the brief.
- An older build's refused save also leaves out a spending limit sent with it. The page says it is not saved.
- Update the API before the apps and the web.

## Left
Land the branch, make a new phone build, and the owner's choice about the nut allergy.

## Done when
- Every row closed with its test or named as left: yes, see the table.
- The counts are in the hand-over: yes.
- Pushed: yes.
- No test runs any more: yes. The test database and Docker started here are stopped.

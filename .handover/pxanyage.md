# pxanyage: nobody is asked their age

Status: finished
Ran as: opus, effort medium. Part 1 of 2. Main merged in up to f58ce8595.

## What changed

- **No age question and no 18+ gate** on web, phone or WhatsApp: not at sign-up, joining, as a guest, in a party or inside a plan. The tick at sign-up is the terms only. The "Are you 18 or older?" card is gone. The phone screen no longer says "people 18 and over".
- **A missing answer blocks nothing:** no vote, pick, booking or party answer.
- **Under-18 protection stays**, for people who said so themselves. They are not offered or given 18+ and 21+ places, and a group plan leaves such a place out while they are in it.
- **A new switch in Me / Settings, "I'm under 18".** It is voluntary. It replaces the old "I'm 18 or older" switch.
- **Plain label** "18+, bring ID" or "21+, bring ID" on places, events, things to do, search, Today, plan options, guest pages, Ask cards and parties. The stricter limit of an event and its venue counts. The label shows for everyone.
- **Words:** terms and privacy say from 13, and under 18 with a parent's or guardian's permission (web, site, legal pack, store drafts, WhatsApp first message). No pop-up. `docs/product/12` section 7 and decision 58 say the same.
- **Open before launch:** two lawyer checks in `docs/OPEN-ITEMS.md` (under-18 use: Data Protection Act s.33, a parent's consent, the Nov 2025 children guidance note; and showing places that serve alcohol).

## The rule for stored answers

- Before this, "no" and "never answered" were stored the same way (`users.declared_18_plus = false`). **They cannot be told apart.**
- So every older unclear answer counts as **no answer**. Nothing was deleted or changed, and nobody is asked again. This rests on the brief: today's accounts are only our own test accounts. I saw nothing in the repository against that, and did not look at any live database.
- That means a tester who once said "no" is **not** protected until they turn on "I'm under 18".
- From now on "said under 18" is its own value, `users.said_under_18`. False means no answer, never "18 or older".
- A date of birth under 18 that the person gave also counts. In plans and parties it counts only while they agree to their private details being used.
- An installed older app can still send its old answer: "no" is stored as under 18, "yes" clears it.

## To land it

- **Run database step `20261224030000_pxanyage_01_said_under_18.sql` before the API goes out.** The API reads the new column.
- That step edits four ranking functions in place. It stops with an error if their text has changed, so if another branch changes them, land this after it and re-run the ranking tests.
- pxrules (`origin/claude/scorecard-guest-count-b466gg`): only `STATUS.md` clashes. In `loop.ts` I kept the old field name `ageMissing` to avoid a clash; it now holds people who said they are under 18.
- `origin/claude/venue-age-limit-enforcement-2wu6qb`: only `STATUS.md` clashed, apart from what was already on main.
- The WhatsApp age branch was not used.

## Each rule failing first

New tests on the old code, then on the new:

| Where | Old code | New code |
| --- | --- | --- |
| API, plans and age | 12 failed, 1 passed | all pass |
| API, 18+ party | failed ("Confirm you're 18 or over") | passes |
| API, Today and pitch ideas | 2 failed, 31 passed | pass |
| Ranking limits | 1 failed, 9 passed | 10 passed |
| Notifications, saved place | failed | passes |
| WhatsApp first message | 1 failed, 35 passed | passes |
| Ask cards | 2 failed | 2 passed |
| Web (5 files) | 8 failed, 44 passed | pass |
| Phone (5 files) | 8 failed, 122 passed | pass |

Some of these fail on the old code only because the label or the column did not exist there.

## Tests run

```
API plans, half 1            Tests  6 failed | 223 passed (229)   the 6 used a missing age to rule a place out; the test now uses a person who said they are under 18, and that file passes
API plans, half 2, pitches   Tests  1 failed | 341 passed (342)   fails the same on main, see below
API guest, auth, booking, party, today, picks, integration, scenarios   Tests  552 passed | 10 expected fail (562)
API modules, own settings:   advisory 39, consents 31, editorial 6, freshness 20, whatsapp offline 20 (9 skipped), ask 118, takes 143, seen 20, whatsapp 82: all passed
API again after the merge    Tests  55 passed (55)
huddle engine                Tests  272 passed (272)
WhatsApp service             Tests  870 passed (870)
notify                       Tests  278 passed (278); database tests 116 passed
agents                       Tests  2376 passed (2376)
ranking                      Tests  345 passed (345); database limits and feeds after the merge 33 passed
contracts                    Tests  357 passed (357); fixtures 37 passed
web                          Tests  2326 passed (2326)
web first screens            63 measured, 0 over 300.0 KB; biggest /me at 299.5 KB
phone                        Tests  2105 passed | 2 failed | 2 skipped (2109)   one fails the same on main (see below); the other (`pb6.test.tsx`, location off) timed out under load and passes alone, 12 of 12
site                         26 passed; store listing 73 passed
SQL (11 files beside this)   2337 checks passed, 0 failed
```

Type checks pass for API, web, phone, site, contracts, ranking, huddle engine, fixtures, agents, WhatsApp and notify. Lint passes on the changed files.

## Faults already on main, not touched

- `plans-late-close.test.ts`, "a vote that lands before the worker's lock look does not put it off": fails in the evening, on main too.
- Phone snapshot "Ask (answer)" misses a "Book" button: fails on main too.
- The ranking fixture loader stops on `menu_items_menu_id_fkey`: a database trigger (`pf18...keep_removed`) drops made-up menus. I switched it off in my throwaway database only.

## Done when

1. No age question or gate; a missing answer blocks nothing: **done**.
2. Under-18 protection stays, "no" has its own value, nothing deleted: **done**, with the limit on older answers above.
3. Plain labels: **done**.
4. Terms and privacy text, `docs/product/12` s.7, decisions, lawyer checks: **done**.

## Known limits

- A guest in a browser with no account cannot say they are under 18, so their age never counts.
- "We decided in the chat" and "It's on" plans do not run the fit check, so a place there is not ruled out. This was so before.
- When a place is ruled out by someone's own answer, the plan says "18+ only" for the group. It names nobody, but a small group may guess.
- The store rating is worked out by the stores from true answers. With bars listed it may come out above 13+. `docs/store/listing.md` says to accept it.
- The WhatsApp consent text stays version 1, and the terms keep their version, so nobody is asked again.
- `/me` on the web is 0.5 KB under the 300 KB limit. The next change there may pass it.
- Not looked at on a real phone. The browser party script (`_e2e/party.mjs`) was updated but not run.

## Left for Nilay or the orchestrator

- The tester invite, tester guide and tester consent (`docs/marketing/TEST-*`, `docs/legal/19` `C-TEST-1`) still ask for testers aged 18 or over. I left them: who we invite to test is a separate choice.
- The lawyer's two answers, before launch.

## Founder said

Nothing typed in this session.

# pwfix-chk-j hand-over

Status: finished

Kind: review. Ran as: the model set in the brief (not named here, per the repository rule), effort high.
Branch: `claude/pwfix-chk-j-review-eqmjvd`. Report: `.review/pwfix-chk-j.md`.

## Founder said
Nothing typed in this session.

## Result

| Fix | Blockers | Majors | Minors |
|---|---|---|---|
| Takedowns | 0 | 1 | 3 |
| Pause | 0 | 1 | 4 |
| Console facts | 0 | 0 | 3 |
| The three together | 1 | 0 | 0 |

- **J-B1, blocker:** the pause step and the takedowns step have the same number, so the database does not start with both. Renumber one.
- **T-M1, major:** Home and Explore can still name a hidden listing to the first visitor after the 5 minutes are up. From the code, the sitemap can too, after 6 hours.
- **P-M1, major:** a booking waiting for the morning ends as failed if booking is paused then. The organiser reads that we couldn't reach the venue, which is not true.

## What changed
Two files: the report and this hand-over. No code. The merge was local, was not pushed and is deleted.

## Tests
On `origin/main` at `232fbb6a3` with the three branches, the takedowns step renumbered on my copy:

```
Console, database          Tests  260 passed (260)
Console, unit              Tests  209 passed (209)
API, changed parts         Tests  170 passed (170)
API ask module             Tests  141 passed (141)
API whatsapp               Tests  90 passed (90)
services/agents            Tests  1265 passed (1265)
services/whatsapp people   Tests  237 passed (237)
Web                        Tests  146 passed (146)
Database (pgTAP), 8 files  2470 ok, 0 not ok
Browser, flows 5 and 5b    2 passed (15.0s)
```

Type checks of admin, web, api, agents and whatsapp are clean, and the web app builds. Three failures that are not from these
branches are named in the report.

## Done when
- Three hand-overs and `.review/pwalk15-r1.md` read: yes.
- All three merged locally with `origin/main`, not pushed: yes, twice, because main moved.
- Pause stops every path, and Ask says so: Ask yes. Every path in use yes, except a city pause on WhatsApp plans (P-N2). See also P-M1.
- No privacy fault remains on takedown pages: none found on listing pages, cards or the API; one left on lists (T-M1).
- No final removal by one press: yes.
- The console's numbers are true: the total is; its table can show one day more (C-N1).
- Database steps run twice and on existing data: yes.
- Report with counts for each apart and "Tests: pass/fail": yes.
- No steps to abuse anything: yes.

## Known limits
- The live page checks (hide, lists, Ask while paused) and the P-M1 test ran on main at `43482c62a`. Main has not changed the pause, booking or takedown code since.
- The withheld B2 details were not seen, so I cannot say the fault that was fixed is the same one.
- Findings marked "from the code" were read, not run.
- Not run: lint, the full suite, the mobile app.

## What is left
1. Renumber one database step. This is needed before pause and takedowns both land.
2. When takedowns lands, settle three conflicts with main. Do not keep main's side of the event share card; the report says why.
3. Fix T-M1 and P-M1, then check those two again.
4. Console facts can land now.

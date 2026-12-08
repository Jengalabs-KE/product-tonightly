Status: blocked
Model and effort I ran as: sonnet, high
What I did: Wrote the test, the README section "Weekly programmes" and a header-only CSV. Read robots.txt of about 25 hosts and the own pages of a few venues. Found 0 rows I can keep, so I wrote none.
Files changed: ops/events/weekly-programmes.csv (header only), ops/events/README.md, ops/tools/tests/test_weekly_programmes.py, .handover/pbp06-build2.md
Wiring files touched: none
Tests run and result:
- `python3 -m pytest -q ops/tools/tests/test_weekly_programmes.py ops/tools/tests/test_opscheck.py`: 2 failed, 67 passed, 10 subtests passed. The two failures are `test_sixty_rows` (0 active rows) and `test_five_per_weekday` (0 per weekday). Every other test passes.
- `python3 ops/tools/opscheck.py validate`: pass ("OK: 10 data files checked, 0 problem(s)").
Rows per weekday: monday 0, tuesday 0, wednesday 0, thursday 0, friday 0, saturday 0, sunday 0 (0 active rows)

Venues left out and why (so Nilay can say if the risk he accepts covers them):
- safaripark-hotel.com: robots allows. Its own piano bar page names the nights (Tue crew-night happy hour 20:00, Wed ladies night, Fri karaoke, Sun 80s) but gives no price and no start time for most. Its terms page says you may not "commercially exploit the website's content or distribute the content to any third party". Left out under the "may not be re-used" rule.
- kempinski.com (Villa Rosa: Sunday brunch 12:30, KES 6,900; Lucca Tuesday steak night 18:00): robots allows. Its legal page bans robots, scraping and copying "without prior express written consent". Left out.
- serenahotels.com (Nairobi Serena Sunday brunch): robots allows, but the Nairobi page had no time or price in the text I could read, and its terms say "personal, non-commercial use" and no copying or publishing. Left out.
- dusit.com (karaoke Wednesdays): robots.txt answered with an Incapsula bot-check page. A bot check is final. Left out.
- thehubkaren.com: its disclaimer forbids re-use (per the brief). Left out.
- hemingways-collection.com: robots allows. The jazz brunch page says KES 9,000 but gives no start time in the text; the terms page answered HTTP 500; the offers page gave 404. No row.
- tamarindtree-hotels.com, movenpick.accor.com, hyattrestaurants.com, nairobiclub.com, sarovahotels.com, mercuryltd.com: robots allows, but the text I read gave no weekday, time and price together. No row. (movenpick.accor.com/accor terms not read.)
- Not reachable from this session (the proxy answered 502 for these names, so I tried nothing else): alchemist, Brew Bistro, Nairobi Street Kitchen, Bao Box and other small venue hosts I guessed; I do not know their real addresses. No proxies or mirrors used.
- Social, ticketing, listing and media pages (SalsaVida, Luma, Meetup, Airbnb, Tripadvisor, news sites): never used as a source.
- I did not open the spam `.sbs` link on tworivers.co.ke.

Self-check against the brief:
- 60 active rows with all fields: NOT met (0 rows).
- At least 5 per weekday: NOT met.
- No row from a refused host; no duplicate: met (no rows; tests pass).
- Source tag and kill switch per source: met (columns `source`, `active`; test `test_one_active_value_per_source` passes).
- No personal data, `validate` passes: met.
- README states the terms rule, kill switch and takedown: met.
- Hand-over pushed: yes.

Known limits:
- Search gives aggregator pages, not venues' own pages, so finding a venue's real own page is the slow step. Most small venues I tried did not answer.
- The price band needs a price or "free" stated on the page. Most venues state none. I would not guess.
- Large hotel groups' terms forbid re-use, so under the stricter rule they are out. That removes most pages that do state times and prices.

What is left or risky:
- To reach 60, Nilay would need to widen the rule (for example: hotel sites whose terms bar copying are allowed, since he takes the terms risk). That is his call. If he does, the readable leads are: Kempinski Villa Rosa Sunday brunch (Sun 12:30, KES 6,900), Kempinski Lucca steak night (Tue 18:00), Safari Park Hotel piano bar nights (no times).
- Someone with the real addresses of independent venues (alchemist, Brew Bistro, Nairobi Street Kitchen, K1 Klub House, Barrels & Stools) could read them on a machine that reaches them.
- No file outside the allowed list needs changing.

Blocked on: enough pages that pass the rules. Looked at: robots.txt and own pages of the hosts above, from this cloud session on 2026-12-08.

## Founder said
nothing

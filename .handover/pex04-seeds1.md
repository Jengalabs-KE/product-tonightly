Status: finished
Model and effort I ran as: sonnet, low
What I did: Read robots.txt for about 130 Nairobi candidate sites logged out; read the home page of each allowed site for feed links and Event markup.
Wrote 68 rows to ops/sources/event-feeds.csv (all robots allowed, all switch off), added one validation rule, documented the file.
Files changed: ops/sources/event-feeds.csv, ops/sources/README.md, ops/tools/opscheck.py, .handover/pex04-seeds1.md
Wiring files touched: none
Tests run and result: python3 ops/tools/opscheck.py validate: pass ("OK: 9 data files checked, 0 problem(s)"). Row count 68 (69 lines with header). Personal-data grep over the new file: no matches.
Self-check against the brief: 68 rows, each with site_url and found_on_url (validate requires them); non-allowed rows must be off (new rule; none present as unreadable sites were left out); no personal data (grep empty); validate passes.
Known limits: The robots check was automatic and crude (blocks only a whole-site disallow for all agents); a path-level rule was not read per feed path. Only home pages were fetched, so many rows are feed_type none or a general site news feed, which a person should confirm carries events. Candidate sites whose robots.txt could not be read were dropped, not listed. Terms of use were not read.
What is left or risky: Several RSS rows are news feeds, not event feeds. Plansy DB tests not run (no PostGIS on the Mac).

## Founder said
nothing

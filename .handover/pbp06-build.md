Status: blocked
Model and effort I ran as: sonnet, low
What I did: Checked the brief, the plan row and the repo. Tried to reach Nairobi venue sites from this cloud session. Stopped without writing any rows, because every row needs a real robots.txt read and a real terms read.
Files changed: .handover/pbp06-build.md
Wiring files touched: none
Tests run and result: none run. No CSV was written, so there is nothing to validate.
Self-check against the brief: none of the "Done when" lines is met. 0 of 60 rows exist.
Known limits: no rows made up. I will not invent venues, times, robots.txt results or terms dates.
What is left or risky: The whole row. It must run on a machine that can reach the venue sites (the plan says "Can run on: mac"). Notes for that run:
- Decision 4 default to apply, kept in one place (the README section, "Terms rule"): (b) for KICC, National Museums of Kenya, Goethe-Institut, Two Rivers Mall, The Hub Karen, Century Cinemax: only after their terms are read; (a) for schema.org markup on a venue's own events page. Every other venue is "Ask Nilay" until its terms are read, so a row needs a terms link and the date it was read.
- `ops/events/weekly-programmes.csv` is already listed as self-checked in `ops/tools/opscheck.py` (SELF_CHECKED), so `validate` only checks it for personal data (phones, emails). The row's checks (60 rows, 5 per weekday, https links, robots "allowed", no refused host) need a test in `ops/tools/tests/`, which this part may add.
- Suggested columns: id, venue, area, weekday, start_time, title, price_band, source_url, date_checked, robots_txt, terms_url, terms_read_on.
Blocked on (only if blocked): Network. From this cloud session, outbound HTTPS to Nairobi venue sites fails (robots.txt for five venue hosts: no connection; only a few hosts such as thehubkaren.com answer). Without that I cannot read robots.txt or terms, so I cannot meet the brief. Also `origin/main` is not present in this clone, so I could not run the `git log origin/main` check for pbp19 by that name; commit bd00e21 "Ops: opscheck follow-up (pbp19)" is in my history, so pbp19 is merged.

## Founder said
nothing

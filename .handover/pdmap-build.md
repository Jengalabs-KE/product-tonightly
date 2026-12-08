Status: finished
Model and effort I ran as: opus, medium
What I did: read Mapillary's robots.txt, terms and API docs logged out (8 Dec 2026). The API host's robots.txt is `Disallow: /` for every robot and the terms forbid ignoring robots.txt, so stop condition (a) applies. I built no job and wrote the findings in `services/ingest/MAPILLARY.md`.
Files changed: services/ingest/MAPILLARY.md (new), .handover/pdmap-build.md
Wiring files touched: none
Tests run and result: none. No Python file was added or changed, so there were no tests to run. `ruff` and `pytest` were not run, because the diff touches no code.
Database tests owed (server gate): none. No job, no loader and no SQL were written.
Waiting on Nilay: choose one (we do not choose for him): (i) no job; (ii) a link-only or embed-only tile job (tiles.mapillary.com, no robots rules) with no people check of our own, which needs his client token and his call under the photo rule (plan/17, T32); (iii) ask Mapillary in writing (terms section 3(c)). Any Mapillary account, client_id or token is his alone. Nothing to switch on.
Terms and robots verdict: API host forbidden; tile route open but cannot check people. (The no-people check and thumbnails need graph.mapillary.com, which robots.txt closes; area search does not. Tile limit: 50,000 requests a day. See MAPILLARY.md.)
  - https://graph.mapillary.com/robots.txt (read 8 Dec 2026, HTTP 200, I fetched it myself): "User-agent: *" / "Disallow: /"
  - https://www.mapillary.com/terms (effective 15 Feb 2024, read 8 Dec 2026), section 5, things users must not do: "Bypass or ignore instructions contained in our robots.txt file"
  - same terms, section 5: no "data mining, robots or similar data gathering or extraction methods not approved by Mapillary"
  - Not forbidding, for the record: https://www.mapillary.com/robots.txt disallows only /dashboard/. The licence is CC BY-SA 4.0 by default (section 3(b)). The credit is the Mapillary logo plus a link (section 11), with no username rule found, so stop condition (b) did not apply.
  - Not checked: the help.mapillary.com Licenses article (403 to the page reader), whether a person detection class exists, and whether thumbnail links expire.
Self-check against the brief:
  - Findings written with links, dates and read/not checked: done (MAPILLARY.md).
  - Paused, opted out or no token means no request: not built (stop condition a). No code calls Mapillary at all.
  - Robots, 401/403, block page, 429, request cap: not built (stop condition a).
  - Match: near and facing, no people, at most 3: not built (stop condition a).
  - No username, id, token or thumbnail in rows or logs: holds trivially. Nothing is fetched or written.
  - Source, licence, credit, page link, fetched time, no duplicates: not built (stop condition a).
  - Takedown and paused source unreadable: not built. The existing source_optouts and purge_source paths are named in MAPILLARY.md for any later build.
  - Hand-over pushed with a status: yes.
Known limits: the API docs page was read through a page reader that summarised its last fifth (rate limits). The Licenses help article is unread.
What is left or risky: no schedule line for ps212, because there is no Mapillary job. The place page needs nothing from this part. Other parts should not add Mapillary photos by another route (scraping www.mapillary.com image pages to find photos by area would get round the API's robots.txt and break terms section 5). If Mapillary later allows it, rerun this brief after reading graph.mapillary.com/robots.txt again.

## Founder said
nothing

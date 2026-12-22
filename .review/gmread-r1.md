# Review: gmread, round 1

DRAFT, from reading only. Each finding is being tried on made-up pages and fakes before it is final.

Round: 1
Findings: 5
Blockers: 1
Majors: 4

1. [blocker] services/gmaps/tonightly_gmaps/match.py:80 two venues whose "website" is on instagram.com, facebook.com or linktr.ee count as sharing a website, so a neighbour with an alike name can be taken as our place. Suggested fix: ignore shared hosts, as services/ingest/tonightly_ingest/match.py does (SHARED_HOSTS).
2. [major] services/gmaps/tonightly_gmaps/parse.py:270 a dollar or euro price range ("$20–30") is cut to "$" and stored as price band 1. Suggested fix: pass the whole label to price.band(), which gives no band for such a range.
3. [major] services/gmaps/tonightly_gmaps/job.py:365 an opt-out by venue name is not checked against the page's name after reading; the place's Instagram and outside IDs are never checked. Suggested fix: the same test as vendor-import's _opted_out.
4. [major] services/gmaps/tonightly_gmaps/cli.py:91 a takedown by a ChIJ place ID finds nothing when the job stored the place under its feature ID, and later runs write it again. Suggested fix: refuse a takedown that resolves to no place of ours, and say so.
5. [major] services/gmaps/tonightly_gmaps/job.py:164 the kill switch is read once at the start; a pause during a run does not stop the requests. Suggested fix: read it again before each page.
Tests: not run yet
Verdict: fix needed

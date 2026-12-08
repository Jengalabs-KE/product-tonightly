# Hand-over: pdmap, review round 1

Status: finished
Model and effort: opus, high
Branch: claude/pdmap-rev1-a1-sbgcmc, from origin/oracle/pdmap (ca1df390)
Report: `.review/pdmap-r1.md`. Verdict: fix needed (0 blockers, 1 major, 3 minor, 1 low). Tests: pass.

## In short

The builder was right that `graph.mapillary.com` is closed to robots and that the terms make robots.txt binding.
But the document says the job needs that host to find photos by area, and it does not. Mapillary's own API page
says to use the vector tiles on `tiles.mapillary.com` for area search. That host serves no robots.txt (HTTP 404),
and terms section 11 names the tiles as a developer tool. A tile job could find photos near a place and facing it,
and link or embed them through www.mapillary.com. It could not check for people or get thumbnails, because both
need the closed API host. So the stop may still be right, but for a reason the document does not give, and Nilay
is not shown the open route (major, finding 1). The fix is to the document only. Nothing should be built until
Nilay chooses.

## Tests

No test file or code changed in the diff, so only lint ran: `python3 -m pip install -r
services/ingest/requirements-dev.txt`, then in `services/ingest`, `ruff check tonightly_ingest tests`.
Result: "All checks passed!" (Run from the repo root, ruff picks up a different config and reports S101 and I001
in tests. That is not the brief's command and not part of this diff.)

## Quoted lines checked (all read logged out, 8 Dec 2026)

- graph.mapillary.com/robots.txt, "User-agent: *" / "Disallow: /" (HTTP 200): matching.
- www.mapillary.com/robots.txt, "User-Agent: *" / "Disallow: /dashboard/": matching.
- Terms effective date 15 Feb 2024 ("February 15, 2024"): matching.
- Terms s5, "Bypass or ignore instructions contained in our robots.txt file": matching.
- Terms s5, "data mining, robots or similar data gathering or extraction methods not approved by Mapillary":
  different. It is cut short. The line goes on "designed to scrape or extract data from the Mapillary Services"
  (finding 2).
- Terms s3(b), CC BY-SA "unless we indicate otherwise", the CC BY-NC-SA example, and licence terms winning on
  conflict: matching.
- Terms s3(a) sends commercial use to s12: matching. The s12 summary is fair but leaves out the duty to prevent
  disclosure and notify (finding 5).
- Terms s3, "prior written permission": matching.
- Terms s11, register for a client_id and "materially supplement": matching.
- Terms s11, credit is the logo plus a link to the homepage or the image page, with no username rule: matching.
- Terms s6, "technology designed to blur the faces of individuals and vehicle license plates": matching.
- Terms s5, no attempt to re-identify or unblur: matching.
- API page: a token is needed for every graph request: matching (the tiles need one too).
- API page: bbox smaller than 0.01 square degrees: matching.
- API page: no paging for box searches: matching ("Pagination is currently supported only in combination with
  creator_username parameter").
- API page: the image fields `captured_at`, `computed_geometry`, `computed_compass_angle`, `is_pano`,
  `creator {username, id}`, `thumb_*_url` and `detections`: matching.
- API page: search 10,000 a minute and entities 60,000 a minute: matching. The tiles' 50,000 a day is missing
  (finding 4).
- API page: nothing said about thumbnail links expiring: matching.
- help.mapillary.com Licenses article: not reachable. It answered 403 to this session too. Its robots.txt does
  not close `/hc/en-us/articles`, so this is a bot block. I did not try to get round it.

## Other things checked

- The build brief text is not in the repo, so I could not read its "Done when". I judged round 1 as earned from
  the hand-over: one self-check line per edge case, a tests line that says none ran and why, and known limits.
- The takedown paths `public.source_optouts`, `private.purge_source(uuid, uuid default null)`, `sources.paused`
  and `link_only` all exist in `supabase/migrations`.
- Pages also read, which are not routes: /open-data (an upload and partners page) and /datasets (research
  benchmark sets).
- Nothing was built, called with a token, signed up for or sent.

## Founder said

(nothing)

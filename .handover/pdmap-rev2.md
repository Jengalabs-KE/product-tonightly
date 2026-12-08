# Hand-over: pdmap, review round 2

Status: finished
Model and effort: Opus 5.5, effort high
Branch: claude/pdmap-rev2-a1-ydun1w (from origin/oracle/pdmap at bc97ac65)
What I did: reviewed only the fix diff `git diff a289a991..origin/oracle/pdmap`. I re-read the pages
logged out on 8 Dec 2026 (three robots.txt files, the API documentation, the terms, open-data and
datasets). I called no tile or API endpoint. Report: `.review/pdmap-r2.md`.
Files changed: .review/pdmap-r2.md (new), .handover/pdmap-rev2.md (new)
Result: 4 findings, 0 blockers, 0 majors (2 minor, 2 low). Tests: pass. Verdict: minors only.

## Round 1 finding 1 (major): fixed

Evidence: MAPILLARY.md:9-14 gives the exact stop reason (the no-people check and thumbnails need
graph.mapillary.com; area search does not). MAPILLARY.md:30 and 39-63 add the tile route, linked,
dated and marked. MAPILLARY.md:32-37 withdraws the old claim. Choices (i), (ii) and (iii) are at
MAPILLARY.md:123-131 and pdmap-build.md:8. The verdict at pdmap-build.md:9 is "API host forbidden;
tile route open but cannot check people".

## Look for, point by point

1. Finding 1 closed in both files, with the three choices clear: holds.
2. Lines that still contradict the new stop reason: two. MAPILLARY.md:119 says the tile route meets
   a "before a job is built" precondition (finding 1). MAPILLARY.md:133 says the build brief applies
   "as written" to choice ii, though the brief needs a people check that choice ii cannot do
   (finding 2). Everything else holds.
3. New facts against the pages: all match. One field list is incomplete (finding 4). See the list below.
4. Leave to build, or a step that breaks rule 1, rule 3 or the photo rule: findings 1 and 2 read
   partly as leave to build. Rule 3 holds, as no token exists and every route needs one. Choice ii
   shows that people are not checked. Finding 3 (low) asks for one sentence on what that risk
   means. Nothing breaks rule 1.
5. Only documents: holds. Three Markdown files; no code, token, account or personal data.

## Facts checked (8 Dec 2026, logged out)

- graph.mapillary.com/robots.txt `User-agent: *` / `Disallow: /`, HTTP 200: matching
- www.mapillary.com/robots.txt closes only `/dashboard/`: matching
- tiles.mapillary.com/robots.txt HTTP 404, no body: matching (0 bytes)
- API page quote on entity endpoints and vector tiles: matching, word for word
- Coverage tile address `mly1_public/2/{z}/{x}/{y}`: matching
- zoom 14 `image` layer fields: matching but incomplete (`sequence_id`, `organization_id` also listed)
- Tiles need a token: matching
- 50,000 tile requests a day: matching, word for word
- 10,000 search and 60,000 entity requests a minute per app: matching
- Embed address: matching
- bbox under 0.01 square degrees, no paging for box search: matching
- Terms effective 15 Feb 2024: matching
- Terms section 11 names "Mapillary vector tiles": matching
- "prior written permission": matching
- Section 5 robots.txt line: matching
- open-data page is not a bulk route: matching
- datasets page is not a bulk route: matching
- Not reachable: none.

## Tests

No test file or code changed; only lint ran.
`python3 -m pip install -r services/ingest/requirements-dev.txt`, then in `services/ingest`:
`timeout 900 ruff check tonightly_ingest tests`

```
All checks passed!
```

## Founder said

(nothing)

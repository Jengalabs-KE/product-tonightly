# Review: pdmap, round 2

Reviewer: fresh session, did not write this work. Model: Opus 5.5, effort: high.
Diff reviewed: `git diff a289a991..origin/oracle/pdmap` at bc97ac65 (three files, all Markdown:
`services/ingest/MAPILLARY.md`, `.handover/pdmap-build.md`, `.handover/pdmap-fix1.md`).
Pages re-read logged out on 8 Dec 2026 (robots.txt files, the API documentation page, the terms,
open-data and datasets pages). No tile or API endpoint was called.

Round: 2
Findings: 4
Blockers: 0
Majors: 0
1. [minor] services/ingest/MAPILLARY.md:119 Item 3 of "What would have to change before a job is built" ("Any one of these") now ends "The tile route (above) is the one open route." Read with line 114, that says one precondition for a job is already met, which reads as leave to build. It contradicts line 13 ("the job as briefed ... cannot be built") and the choice list at line 123. Suggested fix: say the tile route does not meet item 3, because it cannot run the people check, and point to "Nilay's choice" (ii).
2. [minor] services/ingest/MAPILLARY.md:133 "If one of the earlier changes (or choice ii or iii) happens, the build brief (`pdmap-build`) still applies as written". The build brief as written requires a "no people" match (pdmap-build.md:19). Choice ii cannot do that check (line 126). So "as written" cannot hold for choice ii, and a builder must either stop or drop the check quietly. Suggested fix: take choice ii out of this sentence. Say choice ii needs a new brief in which only Nilay's written call removes the people check, and every other guard listed here stays.
3. [low] services/ingest/MAPILLARY.md:126 Choice ii does say that people are not checked. It does not say what that means for Nilay's call: the only safeguard is Mapillary's own blurring, which is not promised to be perfect (lines 86-88), and an embed shows the photo inside our screens, while a link shows nothing until someone taps it. Suggested fix: add one sentence with both points, so the photo-rule risk is plain where he chooses.
4. [low] services/ingest/MAPILLARY.md:48 The field list for the zoom 14 `image` layer is not complete. The API page also lists `sequence_id` and `organization_id` (read 8 Dec 2026). `organization_id` can point to the uploader's organisation. Suggested fix: list both fields, and drop `organization_id` together with `creator_id`.
Tests: pass
Verdict: minors only

## Round 1 finding 1 (major): fixed

Evidence:
- MAPILLARY.md:9-14 gives the stop reason in the words asked for: the no-people check and the
  thumbnails need `graph.mapillary.com`, which robots.txt closes; area search does not.
- MAPILLARY.md:30 and 39-63 add the tile route: address, zoom 14 `image` layer, `creator_id` to drop,
  token is Nilay's, robots.txt 404, terms section 11, 50,000 a day, embed address, and what it
  cannot do. Each line is linked, dated and marked "read by review round 1".
- MAPILLARY.md:32-37 withdraws the old "would need the API host" claim in so many words.
- MAPILLARY.md:123-131 and pdmap-build.md:8 list choices (i), (ii) and (iii). Choice (ii) says
  "with no people check of our own" and needs his token and his call under the photo rule.
- pdmap-build.md:9 verdict is now "API host forbidden; tile route open but cannot check people".

## Answers to "Look for"

1. **Finding 1 closed in both files, choices clear?** Yes (evidence above).
2. **Lines that still contradict the new stop reason?** Two: findings 1 and 2. The rest holds.
   Line 3 ("Verdict: stop") is still true, as no job was built. Lines 69-71 call the API host's
   robots line "the stop line", which matches the new reason. pdmap-build.md:3, 17-21 and 25 speak
   of the brief as written and stay true.
3. **New facts against the pages.** All match (list below). One field list is incomplete (finding 4).
4. **Reads as leave to build, or breaks rule 1, rule 3 or the photo rule?** Findings 1 and 2 read
   that way in part. Rule 3 still holds: every route needs Nilay's token, and none exists. Choice
   (ii) shows that people are not checked (finding 3 asks for the consequence in one sentence).
   No step breaks rule 1.
5. **Only documents?** Yes. Three Markdown files. No code, no token, no account, no personal data
   (no contributor name or id; Nilay is named only as the decision-maker).

## Facts checked (8 Dec 2026, logged out)

| Fact in the diff | Page | Result |
|---|---|---|
| `graph.mapillary.com/robots.txt` is `User-agent: *` / `Disallow: /`, HTTP 200 | https://graph.mapillary.com/robots.txt | matching |
| `www.mapillary.com/robots.txt` closes only `/dashboard/` | https://www.mapillary.com/robots.txt | matching |
| `tiles.mapillary.com/robots.txt` answers 404 with no body | https://tiles.mapillary.com/robots.txt | matching (HTTP 404, 0 bytes) |
| Quote "entity endpoints do not provide any spatial filtering capabilities beyond a very limited bounding box search, and it is expected that clients use vector tiles for such use-cases at scale." | https://www.mapillary.com/developer/api-documentation | matching, word for word |
| Coverage tiles at `https://tiles.mapillary.com/maps/vtp/mly1_public/2/{z}/{x}/{y}` | same | matching |
| `image` layer at zoom 14 with `id`, `captured_at`, `compass_angle`, `is_pano`, `quality_score`, `creator_id` | same | matching but incomplete: `sequence_id` and `organization_id` are also listed (finding 4) |
| Tiles need a token | same (`?access_token=XXX` on the endpoint) | matching |
| "Requests to tiles.mapillary.com are limited to 50,000 per day (not per minute)" | same | matching, word for word |
| Search 10,000 a minute per app; entity 60,000 a minute per app | same | matching |
| Embed `https://www.mapillary.com/embed?image_key=IMAGE_ID&style=STYLE` | same | matching |
| bbox under 0.01 square degrees; no paging for box searches | same | matching ("Pagination is currently supported only in combination with creator_username") |
| Terms effective 15 Feb 2024 | https://www.mapillary.com/terms | matching |
| Section 11 names "Mapillary vector tiles" as a Developer Tool | same | matching |
| "prior written permission" | same | matching |
| Section 5: "Bypass or ignore instructions contained in our robots.txt file" | same | matching |
| open-data page is not a bulk route | https://www.mapillary.com/open-data | matching (upload and partner page, no bulk download) |
| datasets page is not a bulk route | https://www.mapillary.com/datasets | matching (research benchmark sets) |

## Tests

No test file or code changed. Lint only: `python3 -m pip install -r services/ingest/requirements-dev.txt`,
then in `services/ingest`: `timeout 900 ruff check tonightly_ingest tests`. Result: "All checks passed!"

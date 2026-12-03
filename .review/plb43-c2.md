Check: 2
Fixed: (pending)
Still open: (pending)
Tests: (pending)

Targeted check of fixz (`git diff 96e04804 81fbee9c -- services/ingest`, merged at 81fbee9c on oracle/plb43) against the two majors `.review/plb43-c1.md` left open. Reviewer: a fresh session, Opus 5.5, effort high. Report only; nothing was fixed.

Draft: written from the diff before any test run. Verdicts follow once the probes have run on a real database.

## Read of the diff

- Major 2: `match.py:232` now needs `NAME_CONTACT (0.85) <= name < 0.92` for a contact-based match (was 0.6). `osm.py:515-516` counts contacts over every place in the box (`PLACES_SQL`, no target filter) and every OSM venue in the extract.
- Major A: `match.py:312-316` puts an unsure pair to a blocked place in `unsure` (reason `weak_match_blocked`), never in `skipped`. `osm.py:544-556` writes `match_id` null and `possible_place.removed_or_held: true`.

## New findings (draft)

1. [major] apps/admin/src/components/QueueBench.tsx:296 and supabase/migrations/20261202170000_b21_01_admin_actions.sql:338 — a review entry for an unsure twin of a removed or held place looks to the reviewer like a plain new venue, and publishing it brings the place back. The screen shows a possible duplicate only when `match_id` is set; fixz sets it null for these entries and nothing reads `possible_place` or `removed_or_held`. `admin_publish_candidate` checks only `fields.place_id`, so it inserts a new live place. A venue we took down (or one under an open takedown) comes back after one click, with no warning. To verify on the database.

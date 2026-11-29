# B02: discovery pipeline (always-fresh hub)

Runs on `jenga-cloud`, branch `oracle/tonightly-discovery`. Model: Opus. Read `CLAUDE.md`, then `docs/product/16-discovery-and-freshness-agents.md`, `08-places-data-plan.md`, `18-data-flywheel-and-warehouse.md`, and the research in `knowledge/research/` (always-fresh hub, vendors, hospitality and business discovery).

## Goal

The service that keeps Tonightly fresh: it pulls candidate places and events from sources, turns them into one clean record each, scores confidence, merges duplicates, and puts them in a verification queue (auto-publish above a threshold, human check below it).

## Scope (work only inside `services/discovery/`; B01 owns the repo root, `apps/`, `packages/` and `supabase/`)

1. Python 3.12 package `services/discovery` with its own `pyproject.toml` (uv), tests with pytest.
2. Source adapters behind one interface (`fetch() -> list[RawItem]`), each recording source, URL, licence and fetched_at:
   - Luma city and calendar iCal feeds (public).
   - schema.org `Event` and `LocalBusiness`/`Restaurant` JSON-LD from a seed list of public pages, respecting robots.txt, rate-limited, logged-out only.
   - A generic iCal/RSS adapter (venue and organiser calendars).
   - Vendor import (Apify Google Maps and reviews output format), read from a JSON file for now; no key available.
   - Poster-to-event: an interface for a vision model that reads a poster image into event fields; ship a stub and fixtures (no AI key yet).
   - User and venue submissions (form payload).
3. Normaliser to the Place and Event shapes in the docs (title, start, end, venue, address, geo, price, currency KES, ticket URL, category from the 10-category taxonomy, age limit, source links).
4. De-duplication: same event or place across sources (name similarity, geo distance, time window), with a merge record that keeps every source link.
5. Confidence score per item (source trust, number of agreeing sources, completeness, recency) and the rules: publish, queue for human check, or reject. "Opening soon" and closures always go to a human.
6. Freshness: re-check jobs for cancelled, sold-out, moved and closed; `last_checked` on every item.
7. Takedown: a list of opted-out domains and venues that every adapter honours; a takedown function that hides an item and its sources within minutes.
8. SQL for the queue and history tables in `services/discovery/sql/` (B01 owns `supabase/migrations`; these get merged later). Plus a CLI: `discovery run --source luma --city nairobi --dry-run` printing what would be published, queued or rejected.
9. A small fixture set (saved sample pages and feeds, no personal data) so tests run offline.

## Done means

Tests pass offline; the dry-run CLI works on fixtures and, where the network allows, on a few live public feeds; `services/discovery/README.md` explains adapters, scoring and how to add a source; `STATUS.md` on the branch lists what works, what is stubbed (AI, vendor key) and next steps. Commit after each step and push `oracle/tonightly-discovery`. Never push `main`.

## Rules

Logged-out access only; never bypass blocks, CAPTCHAs or rate limits; no proxy rotation. Store facts and links, not copies of posters or long text. No personal data (strip phone numbers of private people). Ports 5182–5183 if you need a server. Stop only your own PIDs. No mention of Claude. Subagents with an explicit model (Sonnet for fixes and checks, Opus for builds). Do not ask questions mid-run: note assumptions in `STATUS.md`.

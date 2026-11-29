# B01: code skeleton and Nairobi places import

Runs on `jenga-cloud`, branch `oracle/tonightly-skeleton`. Model: Opus. Read `CLAUDE.md` and `HANDOFF.md` first.

## Goal

A working monorepo where every app starts, a local database with the first schema, and every Nairobi place from Overture Maps (free, open licence) loaded and shown on a map in the web app. This is the base every later workstream builds on.

## Stack (lead's default; the Fable build plan may change it, so keep things easy to move)

- Monorepo: pnpm workspaces + Turborepo, TypeScript everywhere except data workers.
- `apps/mobile`: Expo (latest SDK), expo-router, one code base for iOS and Android. Boots to a "Tonight" home screen in the brand colours.
- `apps/web`: Next.js (App Router). Consumer web, and later the venue page and admin. First page: Nairobi places on a MapLibre map with OpenStreetMap-based tiles (free), a list beside it, filter by category.
- `packages/tokens`: generated from `brand/tokens.json` for React Native and CSS variables. Fonts: Bricolage Grotesque, Plus Jakarta Sans.
- `packages/core`: shared types (Place, Event, Crew, Plan, Pitch, Vote, Take), API client.
- Database: Supabase run locally with Docker (Postgres + PostGIS + pgvector, Auth, Storage, Realtime). Bind every port to 127.0.0.1. Migrations in `supabase/migrations`.
- `services/ingest`: Python 3.12 + DuckDB. First job: pull Overture Maps places inside a Nairobi bounding box (lat -1.45 to -1.16, lng 36.65 to 37.10) from the public Overture release, map Overture categories to our 10 categories (food, drinks, nightlife, events, hospitality, business, family, culture, wellness, getaways; see `knowledge/research/2026-11-29-venues-hospitality-business-discovery.md`), and load them with source and licence recorded per row.

## Schema v0

`places` (id, name, category, subcategory, location geography, address, phone, website, hours, price level, source ids, confidence, first_seen, last_seen, status), `place_sources` (place_id, source, source_id, licence, fetched_at, raw facts json), `events`, `users`, `crews`, `crew_members`, `plans`, `pitches`, `votes`, `takes` (reviews), `saves`. Keep history columns (first_seen, last_seen) so the warehouse can grow from them. Read `docs/product/` if it exists for field names; otherwise use these.

## Done means

1. `pnpm install && pnpm dev` starts web and mobile (Expo web or a simulator build check); `supabase start` brings up the database; one command loads Nairobi places.
2. The web map shows the Nairobi places with categories; a count per category is printed by the import (put it in `STATUS.md`).
3. Lint, type-check and a few unit tests pass (`pnpm check`). The import has a test on a small fixture.
4. `README.md` in each app and service says how to run it.
5. Commit after each step and push `oracle/tonightly-skeleton`. Never push `main`.

## Rules

- Preview servers on ports 5180–5189 only (web on 5180, Expo web on 5181). Stop only the PIDs you started; never `pkill -f` or `killall`.
- No API keys are available yet (no Google, no AI model key, no vendor key). Do not sign up for anything. Leave clear interfaces and `.env.example` entries for them.
- No personal data. No mention of Claude in code, comments or commits.
- Use subagents with an explicit model on every launch (Sonnet for small fixes and checks, Opus for builds).
- Write what you did, the counts and what is next at the top of `STATUS.md` on the branch. Do not ask questions mid-run: note assumptions in `STATUS.md` and carry on.

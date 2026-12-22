Status: finished
Model and effort I ran as: opus, high (Mac seat mac-plansy-a)
What I did: review round 1 of pu2 (oracle/pu2 at 1bc5caa4) against plan 19 U2: 7 findings, 0 blockers, 3 majors, verdict fix needed. Report: .review/pu2-r1.md.
Files changed: .review/pu2-r1.md, .handover/pu2-rev1.md
Wiring files touched: none
Checks made:
- ps2011 copies: all six copied files are identical to origin/oracle/ps2011 (573588f4); ps2011 has not moved in code since (its later commits only removed hand-over and review files). Nothing missing.
- Source keys: KNOWN_SOURCES matches what the branches write: google_maps_web (pdgmp), tiktok_creative_center (pdttc), ig:trends (pdig), and the event-site keys in services/discovery/config/cities/nairobi.toml on main and ps206 (`ticketing:ticketsasa`; `ticketing:tsasa` appears only in b26lite tests).
- Optional tables: ranking.tiktok_trend_counts (pdttc) and the four discovery_trend_* tables (pdig) have the `source_id` and `fetched_at` columns the helper reads; discovery_sources.source_ref is the uuid it joins on.
- Read paths: events are read straight from public.events under `events_read` in places, trending, Tilly's catalog, the plan engine and guests (finding 1).
- Migration version clash across branches (finding 3).
Tests run and result (Mac, under the heavy lock):
- `pnpm install --frozen-lockfile`: installed; exit 1 for ERR_PNPM_IGNORED_BUILDS (esbuild, sharp), went on
- `pnpm --filter @tonightly/admin typecheck`: pass
- `pnpm --filter @tonightly/admin lint`: pass
- `pnpm --filter @tonightly/admin test`: pass, "Test Files 5 passed (5) / Tests 86 passed (86)"
- Database tests: not run (brief: written, not run).
Known limits: the page was not looked at in a browser; database tests not run.
What is left or risky: findings 1 to 3 need a fix part before pu2 lands.

## Founder said
nothing

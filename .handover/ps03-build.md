Status: finished
Model and effort I ran as: opus, medium
What I did: Read the B08, B21, B25, B27, B32, B46, trending, activities and good-for migrations and the B27 service, then wrote plan/20, the design for importing data Nilay collects himself.
  It reuses sources, place_field_values, purge_source, the takedown actions and the excerpt blocks. It adds a type `own`, a licence class `own_collected` (rank 7, last) and the changes S1 to S12 as text.
  A new service (services/own-import) copies B27's shape and shares only its pure matcher and cleaners, so B27 stays off and separate (N8).
Files changed: plan/20-own-data-import-route.md (new), .handover/ps03-build.md (new)
Wiring files touched: none
Tests run and result:
- `git diff --name-only origin/main...HEAD`: pass
    .handover/ps03-build.md
    plan/20-own-data-import-route.md
- `grep -n "^## " plan/20-own-data-import-route.md`: pass (eight sections)
    10:## 1. Summary for Nilay
    50:## 2. The files you deliver
    187:## 3. Source tags, licence class, risk tier and provenance
    235:## 4. Import steps
    324:## 5. Switches
    393:## 6. Takedown and purge
    468:## 7. Schema and code changes, and tests
    619:## 8. Risks, stated plainly
Self-check against the brief:
- Source tag and per-value provenance for places, reviews, events, trend counts: section 3.1 (source key `own.<platform>.<tool>`, type, licence_class, risk tier, starts paused) and the 3.3 table (one row per kind, with source_id, licence_class, fetched_at). The grep finds 26 lines.
- Kill switch, market switch, review-text switch, each saying what disappears and when: sections 5.1 to 5.3 each have "at once", "within the hour" or "within a day" lines. Section 5.4 covers the hiding rule. The grep finds 69 lines.
- Takedown of one item, one place, one source, with no re-import and every copy named: sections 6.1 to 6.4, and the 6.5 table names every copy (search, cache, trend, warehouse, backups, phones). The grep finds 100 lines.
- Personal data kept out by a field allow-list: section 2.2 gives the read and never-read lists per kind. The trend format is counts only, and a trend file holding a handle fails whole (4.2).
- Reads delivered files only and collects nothing: section 1 says "It never fetches anything, never signs in anywhere, never runs or schedules a collection". N11, N12 and repo rule 1 are stated. Test 45 checks for no network calls.
- Every rule has a named test: section 7.3 lists 45 tests, each pointing back to its section. Section 7.4 is the drill for 2.13.
Known limits:
- No shared document copy. The only document connector in this account is Google Docs, and it is not loaded in this session. No Claude Doc tool is available. plan/20 says so at the top.
- I checked line numbers against the files on this branch's base. purge_source is defined only once (b08_09:181); later migrations hook into it through purge_runs triggers.
- I found two gaps in today's code that affect every source, not only Nilay's. Buzz labels (ranking.buzz) and trending lists keep a purged or paused source's effect until the next hourly run. S11 proposes the fix.
- Events go through B02/B26's discovery store. I did not re-read B26's publish code in depth; step 2.9 should confirm that discovery_items with adapter `own_import` publish as described.
- Backup retention and API response cache times are not in the repo. The 2.13 drill must record them.
What is left or risky: Nilay's choices C1 to C9 in section 1, each with a recommendation. Step 2.9 builds S1 to S12 and the service.

## Founder said
nothing

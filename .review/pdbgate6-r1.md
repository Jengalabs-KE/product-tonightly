Round: 1
Findings: 1
Blockers: 0
Majors: 1
1. [major] apps/api/test/scenarios/driver.ts:274 On main 041f2282 the new plg3e scenario walks (ad94a959) fail 23 tests in 7 files (sc-01, sc-04, sc-05, sc-06, sc-19, shapes-bc, shipped-app), every one with `pending timers: expected [ 'K22', 'walkin_offer' ] to deeply equal []`; 10 later walk steps are skipped, so their booked and night-of checks are not verified at all. It fails the same way when sc-01 runs alone, so it is not load or time of day. The evidence points to the test, not the product: plg3t (2e20227f, merged before plg3e) starts the night timers K13 `walkin_offer` and K22 `plan_expire` at lock (apps/api/src/modules/plans/timers.ts:35-98, loop.ts:254), as plan/12 1.6 says, but the walk model in `tests/scenarios/harness` that `ApiWalk.check` compares against does not arm them. Suggested fix: teach the walk model that a lock (and a re-pick) arms `walkin_offer` and K22 at the table-time offsets from `v2.K`, then rerun `test/scenarios` and confirm the 10 skipped steps now pass; not by filtering the two timers out in the driver, which would stop checking them.
Tests: fail
Verdict: fix needed

## Notes (not findings)
- Database build: 58 migrations each into pdbgate6_tap, pdbgate6_api, pdbgate6_admin, tonightly_b24_pdbgate6 and tonightly_b25_pdbgate6; pex31's two migrations (pex_07_consent_switch, pex31_for_you_consent) applied cleanly.
- pgTAP 26 files / 2873 tests, admin db 110, notify db 74 and ranking db 48 all pass; api passes everything outside `test/scenarios` (wiring "Events tonight" included; the run started at 05:44 EAT, outside the 04:00 to 05:00 window).
- No pgTAP file covers the pex31 consent migrations yet. Not a fault found by this pass, only a gap to know about.
- Severity reasoning: product behaviour looks as designed, so this is not a blocker; it is major because the main group-loop guard is red on main and hides 10 later steps, which could mask a real fault in booking and the night.

# Hand-over: pbp62 rev2 (review round 2)

Status: finished
Model: opus, effort: high

What I did: Reviewed the fix diff `ed825f8e..e729e7d5` (6 files under apps and packages) against round 1's two majors, the plan row's "Done when" and the brief's "Look for" list. Report: `.review/pbp62-r2.md`.

Result: 4 findings, 0 blockers, 0 majors, 2 minors, 2 lows. Tests: pass. Verdict: minors only.
- Major 1 (an ended, cancelled or closed item added to an existing plan): fixed.
- Major 2 (the caller's `reason` line on a shared plan): fixed.
- Minor: Tilly's confirm tap (`addConciergePitch`) still checks only "listed". A place that closes in the 15-minute token window can get in. This is an edge case: places only, and the proposal already drops closed places.
- Minor: the repeat draft's `suggestedOptions` can offer a closed place, and the create step now refuses it. No client reads it yet. The fix hand-over's note that a repeat copies the old options is wrong: it does not, so the repeat main path is not broken.
- Low: the new check runs before the membership and plan-open checks, so the error gives the wrong reason. Nothing leaks.
- Low: the older create path's `options` gets the one-item wording (no "Leave it out", no option index).

Done when: the five-fields-and-3-pitches line is NOT CHECKED (needs the database). "Ended card cannot be pitched" is MET by reading and the pure tests. "Older plan tests pass" is PARTLY CHECKED (the non-database ones pass; the database ones were not run).

Tests run: the contracts request test (11 pass), contracts typecheck, the three API test files (41 pass), API typecheck. Not run: the database contract test and the older database plan tests (no database here).

Files changed: `.review/pbp62-r2.md`, `.handover/pbp62-rev2.md`. No code changed (report only).

## Founder said

(nothing)

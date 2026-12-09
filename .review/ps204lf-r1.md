# Review: ps204lf, round 1 (draft, tests still running)

Round: 1
Findings: 1
Blockers: 0
Majors: 0
1. [minor] supabase/migrations/20261209110000_ps2011_01_data_quality.sql:77 and :105 (on origin/main, not on this branch) The ps2011 data-quality counts (with_photos, photos_over_90d) count every place_photos row. Once ps204 lands, a venue photo that was removed keeps its row (removed_at set, file gone), and a venue row without consent is kept too, so the counts will include photos the place page never shows. Fix at landing, in a small follow-up migration after ps204: count only rows with `removed_at is null` (and, for venue rows, a consent record), the same filter as the `place_photos_read` policy.
Tests: (running)
Verdict: minors only

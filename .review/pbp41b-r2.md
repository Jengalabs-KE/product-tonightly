Round: 2
Findings: (draft, in progress)
Blockers: 0
Majors: (draft)
1. [major] supabase/migrations/20261208123000_pbp41b_01_good_for.sql:710-713 (draft, probe pending) `goodfor_url_key` strips `www.` only after a scheme (`^https?://(www\.)?`). A URL opt-out written without a scheme but with `www.` (`www.guide.example/best`, as a complainant or curator often writes it; `admin_add_optout` stores any 3 to 300 characters) keeps its `www.`, while the link `https://www.guide.example/best` loses it: the keys never match, the link and its chip stay, and a new link to the page is accepted.
Tests: (not run yet)
Verdict: (draft)

## Round 1 majors
1. `decided_by`, `held_voices`, `held_until`: (checking)
2. Domain or URL takedown reaches `good_for_evidence.link`: (checking)

Round: 2
Findings: (in progress)
Blockers: (in progress)
Majors: (in progress)
Tests: (not run yet)
Verdict: (in progress)

Draft written from reading the fix diff (git diff 0fd7f802 19e8dd1e -- supabase packages) before any test run.
Database attacks are next; this file is replaced when they finish.

Early notes from reading:
- Tags: every path (saves, Takes, plan wins, RSVPs, visits, follows, hides) reaches `ranking.affinity_item`, and parsed Asks and
  `replace_affinity` call `ranking.learnable_tag`. A free-text subcategory is no longer a tag unless it is a shared tag or a
  top-level category.
- A tag becomes shared only by a moderator's yes after 10 different people used it (apps/api/src/modules/takes/moderation.ts:437-445);
  the app roles cannot write `public.tags` (select only, b08_02:325-331).
- Organisers: still free text, guarded only by the word list. To be tested: singular and Swahili forms the list misses.

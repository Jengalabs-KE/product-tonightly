# pex32 rev2: hand-over

Status: finished
Model: opus (Opus 5.5), effort: high
Branch: claude/pex32-rev2-a1-smx3g9, from origin/oracle/pex32 (19e8dd1)
Report: `.review/pex32-r2.md` (Round 2: 5 findings, 0 blockers, 1 major. Tests: pass. Verdict: fix needed)

## What I did

I reviewed the fix1 diff (`git diff 0fd7f802 19e8dd1e -- supabase packages`) and its hand-over against round 1's major and doc 20 part 6. I built a scratch PostgreSQL 16 in this container: PostGIS 3.4.2 and pgTAP 1.3.2 from Ubuntu, pgvector 0.8.0 built from source, and stand-ins as in db-create.sh. I applied all 59 migrations to a fresh database and ran 31 attacks at both doors (re-learn and `replace_affinity`). I also ran the new tests against a pre-fix database to check that they need the fix.

## Result

- Round 1 major 1: still open. The tag half is fixed: all six round 1 attacks are refused, and a parsed Ask keeps only shared tags. The organiser and place half is still open: 21 of 22 new ordinary-name attacks got through.
- Finding 1 [major]: the list misses common Kenyan forms. Examples: "Ministry" in the singular (only "ministries" is listed, and the match never drops a plural), "Idd", "Ramadhan", "Maulidi", Swahili wa- plurals such as "Wakamba", "Luyia" (the list has the typo "luyha"), "Bukusu", "Dholuo", "Bunge", "kuchu", "sapphic", "MSM", "ADHD". These organisers, and a place named "...Ministry Centre", are learned.
- Finding 2 [minor]: whole-word terms block ordinary listings: Maasai Market, Somali, Punjabi, Goan and Gujarati food, Critical Mass, Holy..., Revival nights, Jubilee Hall, Trans Nzoia, Meru, Turkana, a bar called Chemist, Bishops Road and more.
- Finding 3 [minor]: tags now come only from about 80 shared tags. 36 of 40 event subcategories and 41 of 45 place subcategories in the fixture world teach no tag (comedy, karaoke, theatre, club, cocktail-bar...). This is a product call.
- Findings 4 and 5 [low]: a real church brand is used as a fixture ("Mavuno"); doc 20 part 6 does not describe the shared-tag rule.
- The brand-name limit (a group known only by a brand) is, in my view, a known limit for the advocate, not a major. The report says why and suggests options.

## Tests

- Unit `test/affinity.test.ts`: 34 passed.
- Database `test/db/affinity.test.ts` (RANKING_DB=1, fresh database): 47 passed.
- `supabase/tests/pex_affinity_test.sql`: 1..112, 112 ok, 0 not ok.
- The same database test on a fresh pre-fix database (0fd7f802): 23 failed (all 12 new tests and 11 changed expectations).
- Not run: full suites, sql-tests, other supabase/tests files, typecheck, lint.
- The scratch databases and worktree are in this container only. The pre-fix database and worktree were removed. Nothing was added to the repo except the report and this hand-over.

## Founder said

(nothing)

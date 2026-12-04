# Hand-over: pbp36 rev1 (review round 1)

Status: finished
Model and effort: opus (Opus 5.5), effort high
Branch: claude/pbp36-rev1-a1-jydlqf. It started from origin/oracle/pbp36 (943c1245). I merged nothing.
Report: `.review/pbp36-r1.md`. 9 findings: 0 blockers, 1 major, 3 minors, 5 lows. Tests: pass. Verdict: fix needed.

## Was round 1 earned (decision 144 (6))
- Build brief "Done when" with a test per edge case: I could not see it. It was not pasted into this brief and is not in `briefs/` (low finding 9). The build hand-over maps every rule in the plan row and the "Further build rules" to a named pgTAP case, so I treated this as met.
- Tests and lint named, run, and output pasted: yes. `.handover/pbp36-build2.md` gives the vitest, typecheck and lint results and the pgTAP totals (1855 checks, 0 failed), with how the database was built.
- Self-check against the brief, with known limits: yes. One line per rule, plus a "Known limits" section (floor 2, sensitive venues in pex34, saves follow visits, the going deviation, trending_inputs).

## What I found
- Major: normal use gets round the floor of 2 (unfollow or block one friend and ask again; or have a second account save 500 items). The viewer then learns one named friend's private saves or Plans. All three ways worked on a real database. The fix needs a decision from Nilay or the advocate: accept that sharing `plans`/`visits` with someone means they can identify you, or make it harder (bands, a minimum pool, follow age, a per-viewer snapshot).
- Minors: `as_of` is trusted (a past time brings back finished nights). Test gaps. `ranking.trending_inputs` counts stale and party `plan_results` (not this branch).
- Lows: `viewerId` is not checked as a UUID; a huge array is sorted before the cut; a `b25_001` merge clash with `oracle/pex32` (keep both lines); vendor names in merge commit and branch names; the build brief is not in the repo.

## Tests I ran (targeted only, all wrapped in `timeout 900`)
- `npx vitest run test/friend-counts.test.ts`: 10 passed.
- pgTAP on a scratch PostgreSQL 16 (PostGIS 3, pgTAP, and pgvector 0.8.7 from apt.postgresql.org unpacked over Ubuntu's 0.6.0; stand-in auth, realtime and vault; the roles anon, authenticated and service_role (inherit); main's 58 migrations plus the 1 new one): `pbp36_001` 115 ok, `b25_001` 14 ok, `001_coverage` 1480 ok, `012_deletion` 47 ok; 0 failed. My setup scripts and the attack file are in the session scratchpad only, not the repo.
- 20 attacks, 4 worked (see the report).
- No full suite and no GitHub Actions. No repo file changed except these two.

## Next
- Nilay or the advocate decides finding 1. Then a fix part (Opus) adds the chosen rule and its pgTAP case, clamps `as_of`, and fills the test gaps. Round 2 follows.
- A separate small part fixes `ranking.trending_inputs` (finding 4).

## Founder said

(nothing said in this session)

# pex31 rev2 (review, round 1) hand-over

Status: finished
Model: opus, effort: high
Base: oracle/pex31 at 0e204a01 (main at 5f50a40d, merge base 0d35a481)

What I did: reviewed the whole pex31 diff against main, including build2's migration (its first review). Report only; nothing fixed.

Report: `.review/pex31-r1.md` (Round 1, replacing rev1's unrecorded report).
Findings: 12. Blockers: 0. Majors: 2. Tests: pass. Verdict: fix needed.

- Major 1: with personalisation "no", For You (`ranking.feed`) still uses own saves, visits and Takes, friends (weight 0.10 and the friends-count reason) and followed list owners. So "withdrawing gives the non-personal order in the next request" holds only for a person with nothing on file. That is all the contract test checks. I judged this pex31's, not pex32's.
- Major 2: notify's "often visited" alerts count no personalisation answer as yes (pre-existing, outside the diff, a two-word fix).
- Old major (picked area dropped): fixed. The marker being the client's word is a minor (forged input). The web sends an unmarked area, but web search runs signed out today, so nothing is lost yet (latent minor).
- Old minors 2 and 3 and lows 5 and 6 are fixed. Old minor 4 (`GET /places?near=`) is still open.
- New database minors, found on a private test database: ties inside one transaction (a "no" after a "yes" loses, 20 runs out of 20); a repeatable-read profile write can miss a "no"; ranking reads the copy, not the function (the 7-year retention gap); `named_place` is missing from the marker.
- No clash with newer main.
- Round 1 was earned.

What ran:
- consents vitest: 30 of 30 passed.
- contracts: 15 of 15 passed.
- mobile explore and search: 120 of 120 passed, after building the workspace packages.
- api typecheck: pass.
- Not run: `consent-switch.test.ts` and the ranking, notify and warehouse database tests. There is no Docker daemon and no PostGIS or pgvector here.
- Instead: the pex31 migration alone on a private throwaway Postgres 16 with stub tables (socket only; stopped and deleted afterwards).

Known limits:
- The build briefs are not in the repo, so "round 1 earned" is judged from the hand-overs.
- The For You and notify findings are taken from reading the SQL and build2's measurements, not from my own database run.
- No attack list: the brief asks for one only in a round with no blocker or major.

## Founder said

(nothing in this session)

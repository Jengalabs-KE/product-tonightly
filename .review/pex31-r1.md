# Review: pex31, round 1 (part rev2)

Status of this file: INTERIM. Findings so far; tests not yet run. Updated as the review goes on.

Reviewed: `git diff origin/main...origin/oracle/pex31` (merge base 0d35a481, branch tip 0e204a01, main 5f50a40d).

Round: 1
Findings: 5
Blockers: 0
Majors: 2
1. [major] supabase/migrations/20261205130000_plfeeds_event_collections.sql:45 (`ranking.feed`, For You: `mine` 45-52, `bubble` 53-66, list `social` 153, `bubble_people` reason) With personalisation "no", For You still uses the person's own saves, visits and Takes (novelty), friends' Takes and visits (bubble score and the `bubble_people` reason) and followed owners (lists). So after a withdrawal the next request is not the non-personal order for anyone who has saved, visited or follows someone. Fix: a migration that replaces `ranking.feed` and gates these on the consent switch, plus a contract test with saves, visits and a friend.
2. [major] services/notify/src/producers.ts:234 (and producers/saved-place.ts:52) "Often visited" treats no personalisation answer as yes. Fix: `coalesce(..., false)` in both places, with a test.
3. [minor] apps/api/src/modules/places/routes.ts:65 `GET /places?near=` still not gated (old minor 4).
4. [minor] apps/api/src/modules/places/discovery.ts:77 the `pointFrom` marker is the client's word.
5. [minor] supabase/migrations/20261130120000_b32_warehouse.sql:409 no profile exports as personalisation on.
Tests: not run yet
Verdict: fix needed

# Hand-over: pex06 chk2 (targeted check of fix2)

Status: finished
Model and effort: opus, high
Branch: claude/pex06-chk2-a1-gnkiri

What I did:
- Read fix2's diff (`git diff d5319ac60^1 d5319ac60`) and round 2's report. Checked the new words against the code: services/discovery (freshness, fetch, schedule, store, adapters, sites) and the concierge's page reader in services/agents.
- Wrote `.review/pex06-c2.md`: Check 2, Fixed 2, Still open 0, Tests pass.

Verdicts:
- Round 2 major 1 ("once a night"): Fixed. The drafts and README now describe the scheduled re-check truly (freshness.py:36-43, :58-68, :83-86, :98-121).
- Round 2 major 2 (04's "only from a feed"): Fixed. The sentence is gone. "We do not read your site" holds for the discovery service (fetch.py:247-249).

New findings (details in the report):
1. [major] The concierge's page reader (services/agents/src/finder/router.ts:530-542; live/page-reader.ts:50, :60, :382, :442) reads partners' event pages whenever a user asks, at any hour. It ignores the held and no-parser site list. A yes to "nightly, and each event up to hourly" would not cover these reads. For 04, only Hustlesasa's broken robots file keeps it out. Fix2 did not bring this; it predates the drafts. Best fixed by a small code task that holds these sites in the page reader.
2. [minor] A network error leaves the re-check due at every 15-minute tick, so a failing page can be requested up to 4 times an hour. The Thursday and Friday check can also follow a normal check 15 minutes later (freshness.py:193-197, :62-68).
3. [minor] A page that lists several events is re-read once per event, so more than once an hour (jsonld.py:228; freshness.py:148-149). Outside this check: the first event's status on such a page is copied to all of its events (freshness.py:101-116).
4. [minor] The reader keeps more facts than the drafts list: organiser, performers, age range and map point for events; phone, hours and cuisine for places (jsonld.py:208-237, :270-283). This dates from fix1.
5. [low] The README schedule line leaves out the business-event checks 14 and 3 days before the start, and the "removed" result on a 404 or 410.
6. [low] 01 to 03's feed ask lost "public" and "with ticket links".

Tests run (pasted in the report): opscheck validate OK; every draft under 150 words (highest 149); the three greps print nothing. No pnpm, database test or GitHub Action was run.

Nothing was fixed (report only). Nothing was sent.

## Founder said

nothing

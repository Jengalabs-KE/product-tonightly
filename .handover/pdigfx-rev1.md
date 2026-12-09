# Hand-over: pdigfx rev1 (review round 1)

Status: finished
Model and effort: Opus 5.5 (claude-opus-5-5), effort high
Branch: claude/pdigfx-rev1-a1-achow0
Report: `.review/pdigfx-r1.md`

## Result

Round 1 of `oracle/pdigfx` (base `b12ee81f`): 2 findings, 0 blockers, 0 majors. Tests: pass. Verdict: minors only.
Review can end; the two minors go to OPEN-ITEMS.md.

1. [minor] `supabase/tests/pdig_trends_test.sql:96`: the new comment says the fixture take counts "once the clock
   passes as_of". It is the other way round: the take counts while the clock is before `as_of`.
2. [minor, pre-existing] `services/agents/test/cost-map.test.ts:802`: the network-file pattern does not know
   `instaloader`, so `trends/client.py` is neither caught nor listed.

## Judgements

- Check-39 rework: right. The place total sums every family, and Plansy's own take adds 1 when the test runs before
  `as_of`. Trends rows can only land in the `instagram` family, and only `mention`/`poster` rows that are not self or
  paid count as mentions (spec `docs/product/19-social-buzz.md:72` says the same). So "instagram mentions = 0" is the
  exact rule. A missing family gives null and fails `is()`, and the builder's mutation run shows the check bites. It
  hides no product bug.
- Cost-map listing of `guard.py`: right. It imports `requests` and sends the real request through the original
  `Session.send` (line 271). The reason is true. The trends source is still `enabled = false`
  (`services/discovery/config/trends/nairobi.toml:8`, unchanged).
- Scope: only the three named files changed. No product code, no migration, nothing under `services/discovery`.
- Round 1 earned: the builder's self-check covers each done-when item with pasted runs and known limits.

## Tests

- `cost-map.test.ts`: 54 of 54 pass. Agents typecheck: pass.
- The pgTAP file was not run: there is no Docker daemon or Postgres server on this cloud machine. I judged it by
  reading it.

## Founder said

(nothing)

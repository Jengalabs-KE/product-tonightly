# Review: pdigfx, round 1

Reviewer: fresh cloud session, Opus 5.5, effort high. Branch reviewed: `oracle/pdigfx` at `f60439f`, against base
`b12ee81f` (`oracle/pdigrs`).

Round: 1
Findings: 2
Blockers: 0
Majors: 0
1. [minor] supabase/tests/pdig_trends_test.sql:96 The new comment gets the clock backwards. It says the fixture take counts "once the clock passes as_of". `ranking.refresh_buzz` counts a take only when `created_at <= as_of` (`20261203130100_b46_03_buzz_first_seen.sql:101`), and the take is made at `now()`, so it counts while the clock is still BEFORE `as_of` (2026-12-09 03:00 UTC) and stops counting after. The builder's own repro (`as_of = now() + 1 hour`) shows the same. The hand-over repeats the slip. Suggested fix: "counts as 1 while the clock is before as_of".
2. [minor] services/agents/test/cost-map.test.ts:802 Pre-existing gap, not made by this build: the network-file check's pattern does not know `instaloader`, so `services/discovery/src/discovery/trends/client.py` (which imports `instaloader` at :157, :193, :205, :213 and makes the real Instagram calls) is neither caught nor listed. The trends job's traffic is covered today only because `guard.py` patches `requests.Session.send` and is now listed. Suggested fix: add `instaloader` to `PY_NETWORK` and list `trends/client.py` in `PYTHON_NETWORK_FILES`.
Tests: pass
Verdict: minors only

## Tests run on the branch as it is (`f60439f`)

- `timeout 900 pnpm --filter @tonightly/agents exec vitest run test/cost-map.test.ts`: pass, `Test Files 1 passed (1)`,
  `Tests 54 passed (54)`.
- `timeout 900 pnpm --filter @tonightly/agents typecheck`: pass (`tsc --noEmit`, no errors).
- `supabase/tests/pdig_trends_test.sql`: NOT run. This cloud machine has the `docker` and `psql` clients but no
  Docker daemon and no Postgres server. Judged by reading it against `ranking.refresh_buzz` (below).
- `pnpm install --frozen-lockfile` exits 1 on ERR_PNPM_IGNORED_BUILDS (esbuild, sharp) but installs every package;
  builds not approved. No CI or workflow run.

## Round 1 earned (decision 144 (6))

- Definition of done: the build brief is not in the repo; its "Done when" items are mirrored one by one in the
  builder's self-check (clock independence, the check bites when trends rows count, Plansy's take cannot fail it,
  label check, cost-map test, `enabled = false`). Each has a run behind it. Accepted.
- Tests the diff touches: pasted with output in `.handover/pdigfx-build.md` (pgTAP file 47/47 at fixed `as_of` and at
  `now() + 1 hour`, mutation run failing as it should, `cost-map.test.ts` 54/54, agents typecheck). Accepted.
- Self-check and known limits: present. Accepted.

## Judgement

### Check 39 rework: right
- The total `ranking.buzz.mentions` is `sum(mentions)` over every family (b46_03:165), and Plansy's own signals
  each carry 1 mention (b46_03:116). So the old check on the place total was clock-dependent: the fixture take
  (made at `now()`) counted whenever the test ran before `as_of`. That was a test bug.
- Reading `by_family -> 'instagram' ->> 'mentions'` asserts the rule at the only place trends rows can land:
  `private.trends_record_buzz` refuses any family but `instagram` (test line 74) and any `mention` channel
  (line 68). A mention is counted only for channels `mention` and `poster` that are not self or paid
  (b46_03:87), so hashtag and own-post rows must give 0. Because the place total is the sum of families,
  instagram = 0 also proves trends add 0 to the total.
- It cannot pass by accident: if the instagram family were missing, `(null)::int` vs `0` fails pgTAP `is()`; the
  builder's mutation (hashtag row turned into a mention row) fails with have 3, want 0. The two added checks (row
  exists, family present) are belt and braces.
- It no longer depends on the clock: the trends observations have fixed `observed_at` (and `first_observed_at`
  copies it), and `as_of` is fixed.
- It hides no product bug: `docs/product/19-social-buzz.md:72` says Plansy people count as mentions and hashtags
  and self-posts never do. The function does exactly that.

### Cost-map listing of `guard.py`: right
- `guard.py` imports `requests` (inside functions, lines 233, 260, 280) and, with no fake transport, sends the real
  request through the original `requests.Session.send` (line 271). So it does open outbound connections and the
  test is right to require it in the list.
- The reason is true to the code: it is the gate every trends request passes, no fee, and the job ships switched
  off (`services/discovery/config/trends/nairobi.toml:8`, `enabled = false`, unchanged). "Our own saved session"
  describes the job rather than this file (the session is loaded in `client.py`), which is fine for a listing.

### Scope and rules
- `git diff --stat b12ee81f..oracle/pdigfx`: only the three files named. No product code, no migration, nothing
  under `services/discovery`.
- No secrets, no personal data, no hard-coded paths. Commits by `jenga-cloud`, no vendor name. No CI or workflow
  touched. `main` not touched.

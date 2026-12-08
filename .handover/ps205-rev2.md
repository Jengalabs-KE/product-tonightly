# ps205 rev2: review round 2 of the public-page reader fix

Status: finished
Model and effort: opus (Opus 5.5), effort high
Branch: claude/ps205-rev2-a1-4z9ily (from origin/oracle/ps205 at 951dbcb)
Report: .review/ps205-r2.md. Round 2: 5 findings, 0 blockers, 0 majors, all minor. Tests: pass. Verdict: minors only.

## Round 1 majors

1. Redirect gate off in scheduled runs: fixed. Probed through GatedFetcher > BudgetedFetcher > PoliteFetcher with three-hop chains (http to https, a cleared path, then the target), sent to `www.`, a subdomain, a look-alike suffix and spelling, another port, a user name, a barred path and an uncleared path. The target was never asked. Left over: a cleared host's robots.txt redirect is followed to any host (minor 1).
2. Re-checks without the list: fixed. The nightly job, top-300 and the `recheck` CLI all pass the gate. Through `Scheduler.recheck`, a missing, broken or "no" list made no request. A redirect off the cleared pages was not followed. Top-300 skips the venue-only place. Left over: a cleared venue's event with a ticket link on another host is never re-checked (minor 2), and no test covers the wiring (minor 5).
3. Westgate: fixed. Held at "no" with its seed commented out. Nothing else is cleared or seeded, and the browser allow-list is empty.
4. Browser: fixed as asked. The WebSocket route is set before the page opens, and the launch uses the closed-port proxy. Unproven: no browser here. WebRTC likely bypasses an HTTP proxy (minor 4).

## Tests

Ran in services/discovery: `uv sync`, then `timeout 900 uv run pytest tests/test_clearance.py tests/test_clearance_rechecks.py tests/test_store_freshness_takedown.py tests/test_schedule.py tests/test_cheap.py tests/test_adapters.py tests/test_b26lite.py tests/test_review_regressions.py tests/test_review_round1.py tests/test_cli.py`

```
190 passed, 72 skipped in 2.59s
```

The 72 skipped tests are the Postgres cases, owed to the server gate. No browser was installed, no GitHub Actions ran, and no live site was read. The probes ran against offline fake transports with made-up hosts, in a throwaway test file that was deleted and never committed.

## Founder said

Nothing.

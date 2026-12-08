# Hand-over: pdmtp, review round 1

Status: finished
Model: Opus 5.5, effort high
Branch: claude/pdmtp-rev1-a1-4jifao (from origin/oracle/pdmtp at 691feb4e)

## Result

Report: `.review/pdmtp-r1.md`. 11 findings: 0 blockers, 3 majors, 7 minors, 1 low. Tests: pass. Verdict: fix needed.

The majors:
1. The README's switch-on step flips Meetup to `parser=True` in discovery's `sites.py`. That would let every
   discovery source read meetup.com outside this job's gate and kill switch.
2. `purge-source scrape:meetup` before the first stored run does nothing, but it prints success, and the next run reads.
3. A takedown by organiser, or by a whole group's URL, hides nothing already stored: `organiser` is dropped
   before the opt-out check, and URL takedowns match stored items exactly.

Round 1 was earned: there was a "Done when" with tests, the builder pasted test output, and the self-check and limits
are in `.handover/pdmtp-build.md`.
Every "Done when" line of the build and every guardrail under "Look for" 5 has a verdict line in the report.

## Tests run (services/scrapers/meetup, each under `timeout 900`)

- `uv sync`: 42 packages from the committed lock; lock unchanged.
- `uv run pytest`: 61 passed in 4.04s.
- `uv run python -m scrape_meetup run --dry-run`: stopped before any request (3 reasons; robots.txt not read).
- `uv run python -m scrape_meetup run --dry-run --fixtures tests/fixtures`: 5 fixture pages, 2 events queued, no network.
- Offline probes (fake transport, in-memory SQLite, sockets patched to fail) for purge, takedown variants, organiser
  takedown, off-host redirect, robots pushback and config hosts. No Meetup page was fetched. I did not run the
  database tests; they are owed to the server gate.

## Founder said

Nothing.

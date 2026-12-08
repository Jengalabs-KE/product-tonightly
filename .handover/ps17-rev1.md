# Hand-over: ps17 review, round 1

Status: finished
Model and effort: opus (claude-opus-5-5), effort high
Branch: claude/ps17-rev1-a1-oazqki
Report: `.review/ps17-r1.md`

Result: 6 findings, 0 blockers, 2 majors, 3 minors, 1 low. Tests: pass. Verdict: fix needed.

- Major 1: staff tools are reachable through the public link. Staging has no staff gateway secret, so anyone who signs in (seeded sign-in) as a number with a staff role gets the staff tools. Only a runbook line guards this.
- Major 2: `sslip.io` is not on the Public Suffix List. So every sslip.io name in the world shares Let's Encrypt's 50-certificates-a-week limit, and the first certificate may fail. The runbook does not say this.
- Minors: gaps in the "only after the yes" guard (`rollback`, `COMPOSE_PROFILES='*'`, `::`), the shared per-address rate limit is understated, and the Oracle security-list wording.

Round 1 was earned: the brief had "Done when", the builder pasted test output, and its self-check lists known limits.
Tests run here: `test-staging.sh` (50 ok, exit 0, T17 checks ran with Docker Compose config and python3), and the `deploy` and `down` dry runs (exit 0). Nothing was started.
The pinned Caddy image was read from the registry: it has no ENTRYPOINT, and its data folder is `/data`.
The providers' claims were checked on their own pages.

## Founder said

(nothing)

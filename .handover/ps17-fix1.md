Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the 2 majors and 4 smaller findings from `.review/ps17-r1.md`. A real run of deploy or rollback with the fixed link on now needs a 32+ character `STAFF_GATEWAY_SECRET`. The start script accepts only `0.0.0.0`. The runbook now names the shared certificate limit, the check before the yes, the shared per-address limit, the network security group advice and the HTTP/3 note.
Files changed: infra/staging/deploy.sh, infra/staging/compose.yaml, infra/staging/staging.env.example, infra/staging/test-staging.sh, docs/ops/STAGING.md, .handover/ps17-fix1.md
Wiring files touched: none (infra/README.md not changed)

Tests run and result:
- `bash infra/staging/test-staging.sh`: pass, exit 0, 80 `ok` lines, no FAIL line. The T17 checks ran (Docker Compose config and python3 were present). The real-run checks use a fake `docker` on PATH that prints a marker if it is ever called; it never was.
- `bash infra/staging/deploy.sh deploy` (dry run): exit 0. Last line: "Dry run finished: ... steps listed, nothing changed."
- `bash infra/staging/deploy.sh down` (dry run): exit 0. Last line: "Dry run finished: 1 steps listed, nothing changed. Add --apply to run them."
- One manual check: `COMPOSE_PROFILES='*'` with `rollback --apply` and no staff secret prints "Fixed link not ready: STAFF_GATEWAY_SECRET must be set..." and "STOP: fix the fixed-link lines". No daemon was used.

Self-check against the brief:
- Real run with the link on and secret unset or short is refused; dry runs exit 0: done (new T17 checks, made-up values, no daemon).
- Same refusal for rollback and `COMPOSE_PROFILES='*'`: done (T17 checks).
- Start script refuses any bind but `0.0.0.0` (`::`, a private address, `0.0.0.0 ` with a space): done (T17 checks).
- Runbook names the shared 50-a-week limit, the certificate-log check before the yes and what to do on failure: done (T17 runbook checks).
- Runbook states the shared per-address limit, the network security group advice and the HTTP/3 note: done (Known limits, "While the link is on", step 8).
- Default config has no `fixed-link` service and a plain deploy behaves as before: the existing checks still pass.
- Finding 1 (staff tools): fixed. I read `apps/api/src/lib/http.ts:115-119`: the staff routes need the `x-staff-gateway` header only if the secret is set. The front door Caddyfile and the web source never add that header, so a set secret keeps the public path out. Added to "What Nilay does once", the settings table and `staging.env.example`. The "start only the link" command is removed, with a plain note that a bare `docker compose up` skips the checks.
- Finding 2 (certificate limit): fixed in the limits table, "Not confirmed" and step 8. It says nip.io is no safe fallback. I did not look up the Public Suffix List again; I used the reviewer's check (list of 7 December 2026). The ZeroSSL fallback stays "not confirmed" (I found no provider statement).
- Finding 3 (guard gaps): fixed (start script, rollback, `*`).
- Finding 4 (one shared address): said in Known limits and step 8. Not fixed in code (see below).
- Finding 5 (security list vs network security group, ports in use): fixed in step 8.
- Finding 6 (HTTP/3 noise): one line of note; no UDP port.

Known limits:
- Nothing was run on a daemon, so the real `compose up` and the certificate request are untried.
- The ZeroSSL fallback without an email is not confirmed.
- The staff secret check proves only that the secret is set and long enough, not that it is a good random value.

What is left or risky:
- Follow-up in `infra/staging/Caddyfile` (off limits here): pass the real visitor address through both proxies, with a test, so the per-address limits are no longer shared.
- `infra/README.md` mentions nothing that changed, so I left it alone.

## Founder said
nothing

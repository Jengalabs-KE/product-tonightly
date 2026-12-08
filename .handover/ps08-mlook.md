Status: finished
Model and effort I ran as: opus, high (Mac seat mac-plansy-b; the part was registered as sonnet/low, the seat runs one model)
What I did (attempt 2, same findings as attempt 1 re-checked; attempt 1 failed only for a missing brief line): read the model settings in the code, compose and the runbook on main (e85520bc); checked the running
staging api and worker containers on jenga-cloud for each variable, presence only (no value printed, nothing changed);
compared with the collected ps111 branch (oracle/ps111), which adds the free-host settings.

Findings:

(a) Key on staging: **no.** Containers from `docker ps --filter label=com.docker.compose.project=plansy-staging`
(api, worker, web, tunnel, front; api and worker up 35 hours). One `docker exec <c> sh -c 'if [ -n "$NAME" ]; then echo set; else echo not set; fi'` per name:

| Name | plansy-staging-api-1 | plansy-staging-worker-1 |
| --- | --- | --- |
| AI_MODEL_API_KEY | not set | not set |
| TILLY_MODEL_PROVIDER | not set | not set |
| TILLY_MODEL_BASE_URL | not set | not set |
| TILLY_MODEL_API_KEY | not set | not set |
| TILLY_MODEL_SMALL | not set | not set |

So Tilly runs with `TILLY_MODEL_PROVIDER` unset, which `services/agents/src/model/config.ts:32` reads as `fixture`:
no real model at all. This explains "Tilly is not useful" (N16). Even a key typed into `.env.staging` today would not
reach Tilly: on main, `infra/staging/compose.yaml` lines 11–30 (the `x-api-env` block used by api and worker) pass no
`TILLY_*` or `AI_MODEL_*` variable, and `infra/staging/staging.env.example` lists none.

(b) What a later part must add so a key reaches Tilly. Already done on the collected branch `oracle/ps111`
(plan/19 row 1.11, not yet on main): it adds to the `x-api-env` block in `infra/staging/compose.yaml` (so both api and
worker get them) and to `staging.env.example`:
```
TILLY_MODEL_PROVIDER: ${TILLY_MODEL_PROVIDER:-}
TILLY_MODEL_CHAIN: ${TILLY_MODEL_CHAIN:-}
GROQ_API_KEY: ${GROQ_API_KEY:-}
CEREBRAS_API_KEY: ${CEREBRAS_API_KEY:-}
GEMINI_API_KEY: ${GEMINI_API_KEY:-}
TILLY_GROQ_MODEL: ${TILLY_GROQ_MODEL:-}
TILLY_CEREBRAS_MODEL: ${TILLY_CEREBRAS_MODEL:-}
TILLY_GEMINI_MODEL: ${TILLY_GEMINI_MODEL:-}
TILLY_BOOKING_HOSTS: ${TILLY_BOOKING_HOSTS:-}
```
If ps111 did not land, the minimum on main's single-host code is `TILLY_MODEL_PROVIDER`, `TILLY_MODEL_BASE_URL`,
`TILLY_MODEL_API_KEY`, `TILLY_MODEL_SMALL` (and optionally `TILLY_MODEL_LARGE`, `TILLY_MODEL_PRICES`) added to the
same `x-api-env` block as `${NAME:-}`. After either, staging needs a redeploy with `infra/staging/deploy.sh`
(Nilay's or the deploy seat's step; not done here).

(c) Names differ: **yes.** plan/17 N16 and `docs/runbooks/rotate-a-key.md:24` say `AI_MODEL_API_KEY`; no code reads
that name. The code reads `TILLY_MODEL_API_KEY` (`services/agents/src/model/config.ts:13,51`) and, after ps111,
the per-host `GROQ_API_KEY`, `CEREBRAS_API_KEY`, `GEMINI_API_KEY`. The runbook row should be corrected when ps111 lands.

(d) What Nilay types into `infra/staging/.env.staging` (names only), once ps111 is on main and deployed:
`TILLY_MODEL_PROVIDER=openai-compat`, `TILLY_MODEL_CHAIN=groq,cerebras,gemini`, then `GROQ_API_KEY`,
`CEREBRAS_API_KEY`, `GEMINI_API_KEY` (his three free keys, FA1) and the three `TILLY_*_MODEL` names (the ps111 README
and `docs/ops/STAGING.md` "Turn on Tilly's free hosts" give suggested model names). Leave `TILLY_BOOKING_HOSTS` empty
until a host passes the bake-off (row 1.13).

Known limits: presence only; I did not check whether `.env.staging` itself holds keys (the brief forbids opening it).
Blocked on (only if blocked): —

## Founder said
nothing

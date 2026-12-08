Status: finished
Model and effort I ran as: Sonnet 5.5 (claude-sonnet-5-5), low
What I did: read the model settings code and staging files; ran 10 presence-only checks on the running api and worker. No code changed.

Findings:

**Short answer.** Staging has no AI model key. Typing one into `.env.staging` is not enough: compose does not hand it on, and the API rejects `openai-compat`.

### (a) Key on staging: no
Each check was `docker exec <container> sh -c 'if [ -n "$NAME" ]; then echo set; else echo not set; fi'`. Containers come from `docker ps --filter label=com.docker.compose.project=plansy-staging` (up 31 hours).

| Name | plansy-staging-api-1 | plansy-staging-worker-1 |
|---|---|---|
| AI_MODEL_API_KEY | not set | not set |
| TILLY_MODEL_PROVIDER | not set | not set |
| TILLY_MODEL_BASE_URL | not set | not set |
| TILLY_MODEL_API_KEY | not set | not set |
| TILLY_MODEL_SMALL | not set | not set |

So Tilly runs on the `fixture` default and answers by rules (`apps/api/src/modules/ask/runtime.ts:6-8`, `level1.ts:6-8`). This probably is part of "Tilly is not useful"; I did not test Tilly's answers.

### (b) What stands between a key and Tilly

**1. Code blocker.** `services/agents/src/live/config.ts:47` allows only `fixture`, `off` and `http`. The API builds Tilly through it (`runtime.ts:164`). With `TILLY_MODEL_PROVIDER=openai-compat` it throws, so Ask would fail, not fall back. The adapter itself is already there (`model/config.ts:58`).
- Fix: `mode(env.TILLY_MODEL_PROVIDER, ['http', 'openai-compat'], 'TILLY_MODEL_PROVIDER')`.
- Also update the stale comments at `live/config.ts:46`, `model/config.ts:10` and `level1.ts:9`.

**2. Compose passes nothing.** `infra/staging/compose.yaml:11-30` (`x-api-env`) has no `TILLY_*` line, and no service uses `env_file`. `deploy.sh:59-60` loads `.env.staging` into the shell, so compose can use the values once listed. Add under `x-api-env`, with **no value after the colon**:

```yaml
  TILLY_MODEL_PROVIDER:
  TILLY_MODEL_NAME:
  TILLY_MODEL_BASE_URL:
  TILLY_MODEL_API_KEY:
  TILLY_MODEL_SMALL:
  TILLY_MODEL_MEDIUM:
  TILLY_MODEL_LARGE:
  TILLY_MODEL_SMALL_BASE_URL:
  TILLY_MODEL_SMALL_API_KEY:
  TILLY_MODEL_MEDIUM_BASE_URL:
  TILLY_MODEL_MEDIUM_API_KEY:
  TILLY_MODEL_LARGE_BASE_URL:
  TILLY_MODEL_LARGE_API_KEY:
  TILLY_MODEL_PRICES:
  TILLY_MODEL_EXTRA_BODY:
```

- **Do not use `${NAME:-}` here**, unlike the other lines in that block. It sends an empty string, which the code does not treat as unset. An empty provider throws (`live/config.ts:38-42`). An empty per-tier URL or model breaks the fallback (`model/config.ts:100-115`).
- The bare form should leave an unset name out of the container (Compose's documented behaviour; not run here). A later part should check this.
- Add `TILLY_MODEL_<TIER>_JSON_MODE`, `_VISION` and `TILLY_MODEL_VISION*` only if a chosen model needs them.
- Only the API uses Tilly today. I found no worker path that builds it (`TillySubmissionReader` is not wired up). Putting the lines in `x-api-env` gives the worker the keys too; put them under `api.environment` if it should not have them.

**3. Example file.** `infra/staging/staging.env.example` names no `TILLY_*` setting. Add the names, **commented out**.

**4. Redeploy.** The containers need a deploy after 1 and 2. Agents do not run it (`compose.yaml:2`).

### (c) Names differ: yes
- `plan/17-review-feedback-build-plan.md:294` (N16) and `docs/runbooks/rotate-a-key.md:24` say `AI_MODEL_API_KEY`. My search of apps, services and infra found no use of it. A key typed under that name does nothing.
- The code reads `TILLY_MODEL_API_KEY` or `TILLY_MODEL_<TIER>_API_KEY` (`model/config.ts:115`).
- The runbook's "Not on staging yet" is confirmed by (a). Its name should be changed.

### (d) What Nilay should type, by name only
Three hosts fit the three tiers. **Which host goes on which tier is my suggestion, not a decision**; the part for plan/19 1.11 should confirm it.

| Host | Key name |
|---|---|
| Groq | `TILLY_MODEL_SMALL_API_KEY` |
| Cerebras | `TILLY_MODEL_MEDIUM_API_KEY` |
| Google AI Studio | `TILLY_MODEL_LARGE_API_KEY` |

- Each of these needs its `TILLY_MODEL_<TIER>_BASE_URL` and model name (`TILLY_MODEL_SMALL`, `_MEDIUM`, `_LARGE`). A tier on its own URL never gets the default key.
- Then set `TILLY_MODEL_PROVIDER` to `openai-compat`, **only after fix 1 is deployed**. The keys alone are harmless before that.
- With one host only: `TILLY_MODEL_BASE_URL`, `TILLY_MODEL_API_KEY`, `TILLY_MODEL_SMALL`.
- Leave unused names out. Do not leave them as `NAME=` with nothing after.
- `deploy.sh` reads the file as shell, so put single quotes round JSON values (`TILLY_MODEL_PRICES`, `TILLY_MODEL_EXTRA_BODY`).

Known limits:
- "not set" also covers a name set to an empty value.
- I did not open `.env.staging`, so I do not know whether a key is already typed there.
- I did not check whether the running image (31 hours old) contains the `openai-compat` adapter; a rebuild covers it.
- Without `TILLY_MODEL_PRICES`, spend limits count free calls at the default prices.
- I saw no automatic switch between hosts in the settings; each tier has one host. I did not read the adapter for retries.

## Founder said
nothing

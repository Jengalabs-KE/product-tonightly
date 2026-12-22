# pf12img-fix1: make main's staging images build again

Status: finished
Model: Sonnet 5.6, effort medium

## Founder said

Nothing.

## Result
Both staging images build from this branch. The API, worker and web images start with no missing module or file.

## Causes
1. API image: `services/notify/src/facts.ts` imports `@tonightly/contracts`. The API imports notify by path, so the image never installed notify's own packages.
2. Web image: the ui-web build reads `design/prototype-v3/tokens.css`, and `web.Dockerfile.dockerignore` left `design/` out.

No further build errors showed up behind these two.

## Change
- `infra/staging/api.Dockerfile`: added `--filter "@tonightly/notify..."` to the install.
- `infra/staging/web.Dockerfile.dockerignore`: added `!design/prototype-v3/tokens.css`.
- `infra/staging/test-staging.sh`: two static checks (pf12) so neither line is lost.
- `apps/api/package.json` and `pnpm-lock.yaml`: unchanged, so no package lint or typecheck was due.

## Checks
`heavy -- bash infra/staging/test-staging.sh --build`: no FAIL line. It builds `plansy-staging-{api,web}:test`, not `:current` or `:previous`. Last lines:

```
apps/api build: ⚡ Done in 299ms
ok   [r2-1] api image builds
apps/web build: ✓ Compiled successfully in 11.4s
apps/web build:   Finished TypeScript in 29.1s ...
#12 naming to docker.io/library/plansy-staging-web:test done
ok   [r2-1] web image builds
```

Start checks, made-up settings:
- API (no network): "api listening" on 5185. `/health` answered 500, as expected with no database.
- Worker (no network): "worker started". Its ticks failed only with `ECONNREFUSED 127.0.0.1:1` (the made-up database).
- Web (bound to 127.0.0.1): "Ready", and `GET /` answered 200.

The three containers and two test images were removed. The `:current` and `:previous` images were not touched. Docker build cache was left in place. `run-clean` was not on the path, so the containers got the `jl.run` label through plain `docker run`.

## Not checked
- Nothing was deployed, and nothing ran against a real database.
- Only the web first page was requested. No other page, API route or worker job was exercised.
- Seen while reading, not changed: `services/agents/package.json` asks for zod 3.24.1, but the image does not install it, and the bundled server uses the API's zod 4.6.7 (`zod` is external in `apps/api/scripts/build.mjs`). It loads fine at start; its runtime paths were not exercised.

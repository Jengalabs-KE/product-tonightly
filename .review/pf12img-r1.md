# Review: pf12img (main's staging images build again)

Round: 1
Findings: 2
Blockers: 0
Majors: 0

## Findings

1. [low] infra/staging/test-staging.sh:45 the new ignore-file check matches the text anywhere in the file. Failing input: change line 17 of `web.Dockerfile.dockerignore` to `#!design/prototype-v3/tokens.css`, or move it above the `design` line: the check still says ok, but the file is left out of the image. Smallest fix: match the whole line (`grep -qxF`), which catches the commented case; the order case is caught only by `--build`. Line 44 has the same commented-line gap for the Dockerfile.
2. [low] services/agents/package.json:28 (already on main) tests and the staging bundle use different zod versions. Tests load zod 3.24.1 for agents; the bundle leaves `zod` external (`apps/api/scripts/build.mjs:14`), so it gets the API's 4.6.7. Failing input: none today. A later `.default({})` on an object with its own inner defaults would fill them in tests and skip them on staging. Smallest fix, in a later part: set agents to zod 4.6.7 and update the lockfile.

## Step 1: the infra diff

**Is every folder the builds use now installed or copied? Yes.**
- API and worker import these by path: `services/agents`, `notify`, `payments`, `trust`, `whatsapp`, and `packages/analytics`, `contracts`, `ranking`. `COPY . .` brings all of them in.
- Of those services, `notify` needs a package the bundler must find in its own folder (`@tonightly/contracts`, `services/notify/src/facts.ts:7`). The new filter installs it. `payments`, `trust` and `whatsapp` import only Node built-ins and relative files.
- `agents` imports `zod` and Node built-ins. `zod` is external, so it needs no install (see step 2). `notify`'s `postgres` and `zod` are external too, and the API has both.
- At build time the web image reads `brand/tokens.json`, `brand/v2/tokens.json` and `design/prototype-v3/tokens.css`. All three are let in. `design/prototype-v3/art` is read only by the manual `generate` script of `packages/tokens`, not by the image build.

**Does the ignore line let in only that file? Yes.** `!design/prototype-v3/tokens.css` is an exact path with no wildcard, and no later line excludes it again. This is from reading Docker's pattern rules. I did not build, so I did not list the image's files.

**Can anything secret now enter an image? No.** The one new file is a tracked CSS file, and a search for key, secret, token=, password and bearer found nothing. `**/.env*` is still excluded. The API Dockerfile copies nothing new. It only installs more locked packages (notify's, including its dev packages).

**Do the two new checks fail if their line is removed? Yes.** Each searched string occurs exactly once, on the line it guards (`api.Dockerfile:8`, `web.Dockerfile.dockerignore:17`). See finding 1 for the weaker cases.

## Step 2: zod 4 against zod 3

**Can it break a real path on staging? I found none.**
- With `zod` pointed at the API's 4.6.7, the agents tests passed: 46 files, 2163 tests. A probe confirmed the agents schemas really were zod 4 there, and that the Explore request defaults, the `window: "day"` rule and the unknown-key refusal behave as expected.
- On zod 3.24.1 the same suite gave 2162 passed and 1 timeout (`test/cost-map.test.ts`, 5 s limit; it passed in the zod 4 run).
- Read in the code: the one `.default({})` (`services/agents/src/finder/explore.ts:96`) wraps an object with no inner defaults, `z.record` is given both arguments, and I found no use of zod internals or of `error.errors`.
- Limit: this ran the source under vitest, not the built bundle against a database or a model host. Error message wording differs between the two versions.

**Did main have it before this fix? Yes.** The fix changes neither `build.mjs` nor any `package.json`, and main's `api.Dockerfile` did not install `services/agents` either. No package depends on `@tonightly/agents`.

## Checks run
- `bash infra/staging/test-staging.sh` (no `--build`): every line ok, including both `pf12` checks.
- Agents tests on zod 3 and on zod 4, through the heavy gate, as above.
- No image was built. The builds and start checks are the fix part's (`.handover/pf12img-fix1.md`).
- `origin/main` is one commit ahead of this branch (`8ccac6ff`, its message says documents only).

Tests: pass

Verdict: pass. The fix is safe to merge. Neither finding holds up the staging deploy.

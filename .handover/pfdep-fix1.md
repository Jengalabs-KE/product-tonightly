Status: finished

# pfdep-fix1: staging scripts name their compose project

Run `pfdep-fix1-a1`. Model: Sonnet 5.6 (`claude-sonnet-5-6`), effort medium.

## Result

Every compose call of the staging scripts, and every written compose command in the two runbooks, now has `-p plansy-staging`. `-p` wins over `COMPOSE_PROJECT_NAME`, whether it comes from the shell or from `.env.staging`.

## Compose calls found

Before the fix, each got the value of `COMPOSE_PROJECT_NAME` if it was set, and otherwise `plansy-staging` (from `name:` in `compose.yaml`).

| Where | Calls |
| --- | --- |
| `infra/staging/deploy.sh`, `compose()` (every call goes through it) | `config -q`, `build`, `up`, `ps`, `stop`, `down` |
| `infra/staging/test-staging.sh`, `cfg()` | `config` (reads files only) |
| `docs/ops/STAGING.md` | tunnel `up` and `logs`, the `sc()` helper (`stop`, `up`, `ps`), fixed-link `logs` and `rm` |
| `docs/runbooks/rotate-a-key.md` | `up -d --force-recreate api worker` |

`seed-demo-collections.sh` makes no compose call. `infra/monitoring/healthcheck.sh` uses `docker logs` only.

## Tests

- New `[pfdep]` checks in `infra/staging/test-staging.sh`: a stand-in `docker` records its arguments while `plan`, `init`, `deploy`, `rollback --restore-db`, `status` and `down` run with `COMPOSE_PROJECT_NAME=other`, from a temporary copy of `deploy.sh`. A second check reads the written commands.
- Before the fix: both "names plansy-staging" checks failed. After: `test-staging.sh` exit 0.
- `bash -n` on `deploy.sh` and `test-staging.sh`: clean.
- `bash infra/monitoring/test.sh` (it checks the runbook lines): 59 passed, 0 failed.

## To know

- **The monitoring test used the Supabase container that also holds staging.** Its part 3 runs `docker exec` in `supabase_db_tonightly`, builds a throwaway database (`tonightly_plmonmon<pid>`), tests backup and restore on it, and drops it. I did not expect this when I ran it. From the script, it does not read or write `tonightly_staging`. I did not query the container afterwards to confirm the drop.
- No compose container was started, and `deploy.sh` was never run for real.
- The two runbooks are outside `infra/staging/**`. I changed them because step 3 asks for the staging documents, and none are inside that folder.

## Founder said
(nothing)

# Runbooks

What to do when something breaks, in plain steps. Written for staging on jenga-cloud today (`docs/ops/STAGING.md`, `infra/monitoring/`). Each one names where production will differ.

| When | Runbook |
| --- | --- |
| An alert says staging is down, slow or broken | [outage.md](outage.md) |
| Data is lost, wrong or a migration broke it | [restore.md](restore.md) |
| A key or password leaked, or it is time to change one | [rotate-a-key.md](rotate-a-key.md) |
| The server is almost out of disk, or builds fail with "no space left" | [full-disk.md](full-disk.md) |
| A places, events or trends job failed; switch the jobs on or off; run the takedown drill on the real importers | [scheduled-jobs.md](scheduled-jobs.md) |
| A takedown drill is due, or you changed how data is loaded, cached or removed | [takedown-drill.md](takedown-drill.md) |
| Walk a takedown on staging: web, phone and API | [takedown-drill-staging.md](takedown-drill-staging.md) |

## How every runbook is laid out

1. **You are here because**: the alert or the symptom.
2. **First two minutes**: read-only checks that tell you which case it is.
3. **Fix**: the commands, each with what it changes. Dry run first where the script has one.
4. **Check it worked**: one command and what good looks like.
5. **Tell people**: who hears what.
6. **Walked once**: the date, who and how long. Empty until someone has done it on staging.

## Rules for every runbook

- Only a person runs these, on the server. No agent and no GitHub Action runs a fix (repo rule 11).
- Secrets are named, never written down. Values stay on the server. Never paste a key into chat, a ticket or git.
- If you are unsure, stop and ask Nilay. Decisions about money, accounts and real users are his.
- Staging has test people only. If you ever find real personal data in staging, treat it as a breach: stop, write down what and where, tell Nilay at once.
- After any incident, add one line to `STATUS.md` and fix this runbook if it was wrong.

## The alert message

Alerts come from `infra/monitoring/healthcheck.sh --alert`. The subject lists the red checks, for example `Plansy staging: FAIL api(FAIL) web(FAIL)`. The body has one line per problem. Run the check yourself to see the same list:

```bash
bash infra/monitoring/healthcheck.sh
```

Which check points to which runbook:

| Red check | Start with |
| --- | --- |
| `api`, `web`, `database`, `worker` | [outage.md](outage.md) |
| `queue`, `failed_jobs`, `errors` | [outage.md](outage.md), section "Jobs are late or failing" |
| `disk` | [full-disk.md](full-disk.md) |
| `backup`, `drill` | [restore.md](restore.md), section "Backups and the drill" |
| `places_job`, `events_job`, `trends` | [scheduled-jobs.md](scheduled-jobs.md), section "Read a failure" |
| `takedowns` | Not an outage: a takedown request is about to miss its 24 hours. Open the staff takedown queue, decide, reply. Escalate to Nilay if you cannot hide the item in time |
| `budget` | Not an outage: a spending breaker tripped. Leave it tripped: it is working. Tell Nilay. Do not raise a cap yourself |

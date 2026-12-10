# infra/

How Plansy runs outside a laptop. Nothing here runs by itself: a person starts it on the server.

| Folder | What it is |
| --- | --- |
| `staging/` | Staging on the jenga-cloud server at zero cost: Docker compose (API, worker, web, front door), the deploy script (dry run by default) and the settings template. Optional, off by default: a fixed public test link (compose profile `fixed-link`, needs Nilay's yes). Runbook: `docs/ops/STAGING.md`. |

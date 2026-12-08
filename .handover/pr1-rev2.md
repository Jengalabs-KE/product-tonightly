# pr1 rev2 hand-over

Status: finished
Model: opus, effort: high
Branch: claude/pr1-rev2-a1-h4nesm
Reviewed: `git diff 9917ca55..origin/oracle/pr1` (head b5a070a5). pdig was read from `origin/oracle/pdig` with `git show` only. pdwmc, pdwkd and pdgeo were read the same way. Nothing was merged or copied.

## Result

Report: `.review/pr1-r2.md`. 11 findings: 1 blocker, 2 majors, 7 minors, 1 low. Tests: pass. Verdict: fix needed.

- Blocker (finding 1 of round 1 still open): custody rule (b) can be met while agent users still read the Instagram session. Agents use Docker on the server, which is root by another name. The wrapper runs job code that agents can edit, and pdig runs a command taken from the environment as the job user. Nobody owns the "checked" step. The fix needs a Q4 for Nilay: either take agents off the docker group and sudo, or run the job on a machine agents cannot reach. Nilay does not log in until then.
- Major: the policy table marks pdwmc (Commons) `allowed: yes`, `robots: api_policy`. That settles Q1 for it, but Commons' robots.txt has `Disallow: /w/` and the built job stops on it.
- Major: the new DPIA section 5A contradicts the DPIA's own sections 1 and 4 ("never log in to collect", "Logged-out only", the Computer Misuse Act measure "Never log in"). The criminal-law risk and the risk to the Meta and WhatsApp accounts are not assessed.
- Round 1: 16 of 18 fixed (15 and 16 as a first pass, Fable pass still owed). Not fixed: 1 and 4.

## Checks (run on origin/oracle/pr1)

- `git diff --check 9917ca55..origin/oracle/pr1`: printed nothing.
- `git diff --stat 9917ca55..origin/oracle/pr1`:
  ```
   .handover/pr1-fix1.md                           |  55 ++++++
   docs/legal/dpia/03-discovery-and-vendor-data.md |  26 +++
   plan/19-sprint-plan-2026-12-08.md               |  27 +--
   plan/21-p3b-architecture.md                     | 234 ++++++++++++++++++++++++
   4 files changed, 329 insertions(+), 13 deletions(-)
  ```
- `grep -c "plan/21"` on plan/19 (`git show origin/oracle/pr1:...`): 14.
- `grep -niE "business session"` on plan/19 and plan/21 (`git grep` on origin/oracle/pr1): no hit.
- Extra: I read the public robots.txt of commons.wikimedia.org (`Disallow: /w/` for `*`) and wikimedia.org (404). No scraper was run, nothing was logged in to, and no GitHub Actions run was started.

## Founder said

Nothing. Nilay did not type in this session.

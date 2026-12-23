# optoutc-rev1: review of oracle/optoutc, round 1

Status: finished
Model: Opus 5.6, effort high
Branch: oracle/optoutc-rev1-a1 (commit only, nothing pushed)
Report: `.review/optoutc-r1.md`

**Verdict: fix needed.** 0 blockers, 1 major, 3 minor, 3 low.

- **The major:** the list of tracking parameters is too short. An opt-out pasted from the Facebook app (`&mibextid=`), an ad (`?gad_source=`, `?gbraid=`) or a ticket site (`?aff=`) no longer stops the page. Main's discovery list stops all of these. The fix is a longer list, in Python, SQL and TypeScript, with rows in the shared list.
- **The rest of the job is right:** the three languages agree on 11,443 links and 12,000 pairs, and links that name no account stop only themselves.
- **Merge with main (ce05c6e89):** one conflict, in `apps/admin/test/db/harness.ts`. The report says exactly how to solve it. The merged tree passes the tests I ran.
- **One test fails:** Ask `level1.test.ts` "with every free host at its limit", on the brief's list of old failures.
- **Not run:** the Nairobi listings tests and a real discovery tick.
- `fastsetup db create` refuses this repository, so I built my own database with `apps/api/scripts/test-db.sh`. It is dropped.
- I changed no code. Only these two files are new.

## Founder said

Nothing.

# pvplusdoc-rev2: first review of PVPLUSDOC

Status: finished

Model and effort: ran on the model the brief set, confirmed from the session record, effort high. The model is not named here because the rules bar AI names in the repository.

Result: **0 blockers, 1 major, 6 minors.** Report: `.review/pvplusdoc-r1.md`. Reviewed the builder's branch at tip `4c2fa60b1`.

## Founder said

(Nothing typed by Nilay in this session.)

## What changed

- `.review/pvplusdoc-r1.md`: the review (new).
- `.handover/pvplusdoc-rev2.md`: this file (new).
- Nothing else. The builder's documents were not edited.

## Tests run

Documents only, so there are no test count lines.
- `git diff --check origin/main...<branch>`: clean.
- `git merge-tree --write-tree origin/main <branch>`: clean, no conflicts.
- `git diff --shortstat` on the five documents: `5 files changed, 12 insertions(+), 11 deletions(-)`.

## Done when

- Reviewed against minors 1, 2, 3, 6 and 7 of `.review/pl2-plus-c1.md`: done. 1, 3 and 7 closed; 2 partly closed; 6 closed for asks and wrong for live searches (the major).
- Every changed figure, cap and file:line checked against the code and `DECISIONS.md`: done, table in the report. One is wrong: 5 live searches a day on Free is marked [open], but DECISIONS #18 decided it.
- Nothing reads as decided that is not: one exception, 26:187 last sentence (minor 1).
- No price, limit or code changed: confirmed.
- Public repository: added lines hold no personal data, secrets or AI names.
- Report only, with counts at the top: done.

## Known limits

- The first commit of this file quoted the builder's full branch name, which holds an AI vendor name. It is removed here but stays in this branch's history, because force-push is not allowed. A squash when landing clears it.
- The link between Plus's limits and the model figures was checked by arithmetic on the documents' own numbers. The financial model was not re-run.

## What is left

- Builder: fix M1 (one sentence in 08:327), and the minors if the orchestrator wants them, then a short check.
- Orchestrator or Nilay: GitHub reports this repository as public, while `CLAUDE.md` says private. Confirm that is intended.

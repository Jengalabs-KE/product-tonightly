# Hand-over: plwa-rev1 (review round 1)

Status: finished
Model and effort: opus (Opus 5.5), high

What I did: I reviewed `oracle/plwa` (e89cb58) against `main` at 3b27c12. The change is 17 files, all in `services/whatsapp` plus the builder's hand-over. I checked it against the goal, the brief's Done when, plan/03 8.5 and 8.6, and the repo's CLAUDE.md. I reproduced the suspect paths with throwaway probe tests on the simulator, then deleted them. The report is `.review/plwa-r1.md`.

Result: 9 findings: 0 blockers, 2 majors, 6 minors, 1 low. Tests: pass. Verdict: fix needed.
- Major 1: friendly replies that start with "no" ("No shida", "no issue", "No changes, all good", "No, it's fine") are read as a clear refusal. On a request they decline the booking; on a reminder they become "venue cancelled", with a notice owed to the organiser.
- Major 2: after a venue confirms, a tap on No or Another time on the older request buttons is dropped. The venue is told "closed", and neither the desk nor the organiser hears about it. A test locks this in as correct.

Checks run: `pnpm typecheck`, `pnpm lint`, `pnpm test` (527 tests pass) and `pnpm sim` (pass), all run in services/whatsapp. The filtered turbo run would not start in this container ("Exec format error" when spawning). That is the container, not the branch.

Limits: the build brief for plwa is not in the repo, so I checked its Rule lines through the README, the builder's hand-over and plan/03. I fixed nothing (report only).

Next: the builder fixes the 2 majors (and the minors if cheap), then round 2.

## Founder said

(nothing)

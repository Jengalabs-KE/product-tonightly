# Hand-over: ps22 chk2 (targeted check 2 of the round 2 major's fix)

Status: finished
Model and effort I ran as: opus (claude-opus-5-5), effort high
Branch: claude/ps22-chk2-a1-u672ub (based on oracle/ps22 at 27cb4123)

What I did: checked the fix diff `git diff af4f48ac 27cb4123` against finding 1 of `.review/ps22-r2.md`. Report: `.review/ps22-c2.md`.

Result:
- Check: 2. Fixed: 1. Still open: 1.
- The round 2 major is fixed for every case it names (probed with the real `scoreTrending`): Plan of 8 + 1 save 0.556 Reliable, below the doubled place; birthday Plan of 15 0.175; Plan of 3 + 3 menu taps 0.694; cancelled-Plan RSVPs 0.556; new place 2.0 (was 8.8). Round 1's major stays fixed.
- New major opened by the fix (finding 1): the Plan bound caps recent at the usual Plan level while normal keeps it, so a real rise in group Plans is hidden. Plans doubled at a Plan-heavy place with saves flat: 1.00 Reliable (before 1.735); everything doubled: 1.46, ranked below a non-Plan place that rose 1.6×. Suggested fix: let the bound grow with the number of Plans (picks are one per Plan), or count RSVPs per Plan in the database.
- Two minors: doc 21 line 91 no longer true for Plans; one group's members' saves can still lift their place (same shape as round 1 finding 6).
- Edge cases of the bound (rest 0, no history, big usual Plan level, every `maxSignalShare` value, finite and > 0): all fine.

Tests: pass. vitest trending + trendingJob 81/81; red-first on the old `trending.ts` 3 of 4 new tests fail; build, typecheck and lint pass. Database tests not run (no SQL change; owed to the server gate). The throwaway probe file was deleted, never committed.

What is left: finding 1 goes to Nilay through the orchestrator; I fixed nothing (report only).

## Founder said

(nothing)

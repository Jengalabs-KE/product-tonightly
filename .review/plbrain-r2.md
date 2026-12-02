# Review: plbrain, round 2

Reviewed: the fix since round 1, `git diff 6a135b0 40e1128` (one line in `factory/knowledge/departments/places-data/README.md` plus `.handover/plbrain-fix1.md`), against the round-1 report `.review/plbrain-r1.md`. Branch `oracle/plbrain` at 40e1128 against `main` at 9f03198. I re-ran a short set of round-1 checks over the whole brain.

Earlier major (round 1, item 1): **fixed.** `departments/places-data/README.md:4` now says "Data class: red (the highest class of its work: review text can carry a reviewer's name ...). Owner to confirm." Nothing else in the brain still calls places-data amber (grep for amber, red, green and "data class" over `factory/knowledge`). There were no blockers in round 1.

Round-1 minors 2 to 9 and low 10 are unchanged, as the fix brief allowed. They go to `OPEN-ITEMS.md` and are not counted again here.

Round: 2
Findings: 3
Blockers: 0
Majors: 0
1. [minor] factory/knowledge/README.md:40 The red class still says "personal data of real users". The fix rests on the point that "a reviewer who is not a user is still a person", but this definition does not say so. Read word for word, a vendor reviewer who is not a Plansy user fits neither red ("real users") nor amber ("no private people's records"). Fix: say "personal data of real people, users or not (for example a reviewer in vendor review text)".
2. [minor] factory/knowledge/departments/curation/README.md:4 Curation stays amber, but the same reasoning as the round-1 major applies to part of its work. Curation clears takedowns first thing each day (`people.md:14`, `ops/handbook/CURATOR-HANDBOOK.md` section 2). Section 5 says a takedown can come from "a reviewer". The takedown log holds the requester's details. The risk is smaller than places-data had: the handbook sends every personal-data request to the founder (section 5 item 6), and the console seals contacts. Fix: class curation red for takedown work (and amber for the rest), or say in line 4 that takedowns from people go under trust-and-safety or legal-privacy (red). Owner to confirm, with round-1 minor 2.
3. [low] .handover/plbrain-fix1.md:10 The fix hand-over pasted only "links 26 problems 0". It left out the path count and the known `START-ON-SERVER.md` gap, which round 1 reported as "paths 274 problems 1". Fix: paste the full output line next time.
Tests: pass
Verdict: minors only

## What ran
- Link and path check (my own script, run against the branch at 40e1128) over `factory/knowledge`: `links 26 paths 275 problems 1`. The one problem is `START-ON-SERVER.md` (`skills/README.md:29`). The builder flagged it on purpose, and it is still not on `origin/main`. The path count went up by one because the fix line cites `factory/knowledge/README.md`, which exists. No link broke.
- Lean code check (CLAUDE.md rule 11): `turbo run lint typecheck test --filter='...[9f031980b]' --dry-run` selects package `//` only, with **0 tasks**. The change is docs only and outside every workspace package. No lint, typecheck or unit test applies. I did not run the full repo suite: rule 11 keeps that for when the founder asks, and no dependencies are installed in this container. No server heavy gate was needed in the cloud.
- Scope: `git diff --name-only 9f03198...oracle/plbrain` lists only `factory/knowledge/**`, `.handover/plbrain-*` and `.review/plbrain-r1.md`. No code, no workflow, no `main` change.
- Personal data and secrets: grep over `factory/knowledge` and the fix hand-over for the founder's name, emails, +254 and 07 numbers, home paths and key or token strings. Only hit: "tokens" meaning design tokens in `brand-design/README.md:5`.
- Re-ran these round-1 checks:
  - Index against the register: decisions.md rows 1 to 43 match the 43 rows of `DECISIONS.md` at 9f03198. Every `#n` cited is between 1 and 43 (`#93` and `#2457` are colour codes).
  - Curator date: still "1 Feb 2027" in `people.md:14`, `curation/README.md:3` and `skills/README.md:15`. This is round-1 minor 3, still open.
  - "Cited in `CLAUDE.md`": `decisions.md:7` is unchanged. This is round-1 minor 6, still open.
  - Data-class consistency across all seven department files: one gap, finding 2.

# Hand-over: pbp03, part rev2 (review round 1)

Status: finished

Model: opus. Effort: high.

Branch: `claude/pbp03-rev2-a1-840oml`, from oracle/pbp03 at `516f7ade` (the tip when fetched). Main read at `5f50a40d`.

## What I did

Reviewed `docs/product/22-habit-loop.md` (row `pbp03`) as round 1 for `pbp14`, against section 5d, the privacy pack, repo DECISIONS #12, #21 and #40, and the built code on current main. Wrote `.review/pbp03-r1.md` anew with `Round: 1`, after reading the old report.

Result: 17 findings, 0 blockers, 1 major. Verdict: fix needed.

- Old major 1 (alert budget as built): fixed. Checked against `policy.ts` step 6, `facts.ts` `countSent` and `config.ts`.
- Old major 2 (missing C-PER reads as yes): fixed as asked (four places, owner, gate, both tables).
- Old major 3 (C-NOT v2 missing): fixed. The open v1-no choice leaves no unsafe default: without a `c-not-2` record every alert is suppressed, and the never list's "asked once" stands until Nilay and the advocate answer.
- New major (finding 1): the C-PER gate covers only "never asked". Nothing on main ever sets `taste_profiles.personalisation` to false, so a person who says no or withdraws C-PER in Settings still gets Thursday ideas ranked by taste (`ranking.feed` reads only that column). The gate's test would pass. `STATUS.md:926` already records the withdrawal gap.
- New minors: rule 3's test cannot fail on the built code; `plan_shared` is now built on main with other properties (and a cap of about 16 minutes); C-WAR v2 does not exist either. Two new lows: a blank line breaks the Nilay questions table; the v1-yes cell reads as both open and decided.
- Old minors and lows 4 to 14 all still hold and are listed again (9 minors, 2 lows).
- Advocate questions: 8 listed; two are missing (C-PER withdrawal, C-WAR v2 and C-MKT words). With those added, the list is complete.

## What ran

- `git diff --name-only origin/main...origin/oracle/pbp03`: 5 files, all documents (the spec, three hand-overs, the report).
- Row-id check (a scratch script, `python3 -I`): 37 ids cited, 191 queue rows in the build plan, one not a row (`pui18`, a UI-plan id the plan itself cites).
- Vendor and tool name grep on the spec: 0.
- No code tests: documents only, no package changed. No CI, no workflow touched.

## Founder said

Nothing.

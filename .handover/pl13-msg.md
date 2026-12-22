# PL13 (row PM1): message guide for the marketing month

Status: finished. Draft waits for Nilay's approval. Nothing published or sent.

**Run as:** effort high. Model: the one named in the brief (model names are not written into repo files). No helpers or sub-sessions.

## What changed

- New: `docs/marketing/MESSAGE-GUIDE-2026-12-22.md`.
- New: this hand-over.
- No code, `STATUS.md` or other docs changed (the brief limits the files to these two).

## Tests

No code changed, so lint, typecheck and tests were not run. No repo test reads `docs/marketing/`
(`tests/unit/visible-name.test.ts` covers `docs/store`, not this folder). Checks done instead:

```
proof paths on origin/main: 16 ok, 0 MISSING
c7ed8063 on main
fac238c2 on main
no vendor names
5 open choices
claim rows with a proof or reason: three messages 3, doubts 5, opening lines 5, not-yet claims 11
```

## Done when

| Line | Met? |
| --- | --- |
| Who it is for: three groups, the organiser first | Yes, section 1 |
| One-line promise | Yes, section 2 |
| Three supporting messages, each with proof in the product today | Yes, section 3 (proof is code on `main`, not a live or public app) |
| Words to use and avoid | Yes, section 4 |
| Tone, with Swahili and Sheng examples | Yes, section 5. Not checked by a native speaker |
| Answers to the five likeliest doubts | Yes, section 6 |
| Five opening lines for short videos | Yes, section 7 |
| Claims we must not make yet | Yes, section 8 |
| Each claim names the feature or document that proves it | Yes: tables in sections 2, 3, 6, 7, 8; sources under sections 1, 4, 5 |
| Open choices for Nilay, five at most | Yes, five (section 9) |
| About two pages | Partly: about 1,700 words, so nearer three printed pages |

## Known limits

- "On main" was checked by reading code and commit history. Nothing was run, and nothing was tried on a phone, a browser or the test site.
- `STATUS.md` says "not merged" for some work that is on `main` (for example pb4, pb5, pt40). The guide follows the code.
- `plan/24` is read from `origin/mac/plansy-finish-plan` (`69d9f724`); it is not on `main` yet.
- `main` moved during the session, from `dc13a409` to `94c1f241` (search-trend counts, source off). No claim changes. The branch was not merged with it.
- Swahili and Sheng lines need a Nairobi speaker before use.
- PM8 (a check by someone who made none of it) is still needed.

## What is left

- Nilay: approve the guide and answer the five choices.
- PM6: the draft landing page in `apps/site` carries claims that are not true yet (listed at the end of the guide).
- Orchestrator: this session was assigned the branch `claude/pl13-msg-review-trd1uy`. `CLAUDE.md` says branch names must not name the AI vendor (decision 146). I pushed only to the assigned branch. Land the commits without that name (fast-forward or cherry-pick, no merge commit that quotes it).

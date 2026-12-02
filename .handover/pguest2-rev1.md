Status: finished
Model and effort I ran as: opus (claude-opus-5-5), high
What I did: Round 1 review of oracle/pguest2 (part wire) against origin/main and the build brief's Done-when lines. Report only, no fixes.
Report: `.review/pguest2-r1.md`. Round 1, 7 findings: 0 blockers, 2 majors, 4 minors, 1 low. Tests: pass. Verdict: fix needed.
Majors:
1. All guest calls reach the API from the web server's one address, so the API's per-IP limits apply to every guest on the site together (about 150 open pages, or one script, locks everyone out). The fix needs an API file.
2. A locked plan offers "I'm coming" / "I can't make it", but the real API refuses every answer on a locked plan (409 plan_closed). The mock and the stand-in API accept those answers, so the tests pass anyway.
Checks I ran: web build, typecheck, lint, unit tests (206/206), next build, Playwright (36/36). I did not run the API's database tests or the page against the real API.
What is left: a fix part for the 2 majors (finding 1 needs `apps/api` on its file list), then round 2.

## Founder said
nothing (headless API-overflow session; no one can type in it)

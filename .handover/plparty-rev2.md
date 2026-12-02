# Hand-over: plparty rev2 (review round 2)

Status: finished
Model and effort I ran as: Opus 5.5 (claude-opus-5-5), effort high
Branch: claude/plparty-rev2-a1-su2lrh (report only, no code changed)

## What I reviewed
- The fix diff on `oracle/plparty` since the round 1 review: 58f0017..183c223 (fix2, which also brought in fix1's file changes). That is 20 files under apps/mobile/app, apps/mobile/src/features/party, apps/mobile/src/shell/links.ts and apps/web/app/(guest)/party, plus .handover/plparty-fix2.md.
- Each round 1 blocker and major against `.review/plparty-r1.md`, and the B31 API routes the new web path relies on (apps/api/src/modules/parties/routes.ts, read.ts).
- The build brief is not in this repo, so I checked the rules the hand-overs and the party README state. They hold: the invite text and link never carry the address; guest calls are bound to one planId; the address comes only from getMyParty for accepted guests.

## Round 1 findings
- Blocker 1 (app screens unreachable): fixed. The three route files are there, the Plan tab has "Host a party" and "Your parties", and links.ts accepts party/new, party/<id> and parties. Tested in routes.test.ts (file and link checks, not a router run: low 7).
- Major 2 (an answered guest is locked out when the link is off): fixed in the code. PartyGone lets the guest sign in, pick the party from their list and open it with getMyParty and no link code. The API gives an accepted guest the address that way. The test covers only the call layer (minor 2).
- Minors 5, 6 and lows 7, 9 from round 1: fixed, with tests. Minors 3 and 4: only partly fixed (minors 4 and 5 in this round). Low 8: still open.

## Result
Report: `.review/plparty-r2.md`. 9 findings: 0 blockers, 0 majors, 5 minor, 4 low. Verdict: minors only. Under decision 144 this ends review; the minors go to OPEN-ITEMS.md.

## Tests I ran (cloud, on oracle/plparty at 183c223)
`pnpm install --frozen-lockfile` stopped with "Ignored build scripts" (esbuild, sharp), as in round 1. The modules were already there. Then `pnpm --filter '@tonightly/mobile^...' --filter '@tonightly/web^...' run build`: pass.
- web: typecheck pass, lint pass, test pass (Test Files 16 passed (16), Tests 160 passed (160))
- mobile: typecheck pass, lint pass. First test run: 1 failed, 411 passed. The failure was in src/features/me ("a voice note becomes Tilly's draft…", a 4 s timeout), a file this branch does not touch. The file passed alone (39/39). A second full run passed: Test Files 25 passed (25), Tests 412 passed (412).
- API database tests: not run (no Docker here). The API is unchanged on this branch.
- Rules: no vendor names, hard-coded paths, secrets or personal data in the diff. The fix commits are by Jenga Labs. The orchestrator's merge commit subject names a vendor branch (low 9). main is untouched.

## Founder said
nothing

# Hand-over: plparty rev1 (review round 1)

Status: finished
Model and effort I ran as: Opus 5.5 (claude-opus-5-5), effort high
Branch: claude/plparty-rev1-a1-fqeszh (report only, no code changed)

## What I reviewed
- `oracle/plparty` (21989e0) against `main` at c65455dd5: 21 files under apps/web/app/(guest)/party and apps/mobile/src/features/party, plus .handover/plparty-build.md.
- The goal: create a party in the app and on the web, share it, and the guest page reads the real routes.
- The B31 API it calls (apps/api/src/modules/parties, packages/contracts/src/parties.ts) and its tests, to check the pages against what the real routes return.

## Round 1 earned (decision 144 (6))
- Done when, with a test per line: yes (in the review brief).
- Builder ran the tests and lint and pasted the output: yes, for web and mobile, the two packages changed. API database tests were not run (no Docker), but the API did not change.
- Self-check against the brief, with known limits: yes.
- The build brief's own Rule lines: the build brief is not in this repo, so I could not read it. I checked the rules the hand-over and the party README state instead: the invite text and link never carry the address; the guest calls are bound to one planId and link code; the address shows only for accepted guests (the API enforces this). These hold.

## Result
Report: `.review/plparty-r1.md`. 9 findings: 1 blocker, 1 major, 4 minor, 3 low. Verdict: fix needed.
- Blocker: the app screens cannot be reached (no route files under apps/mobile/app, no entry point), so you cannot create a party in the app. The builder named this as a known limit, because those files were outside its part. The next part needs those files.
- Major: on the web, a guest who already answered is locked out once the host turns the link off. The page asks only `partyPreview`, which then returns 404, so the guest sees "link expired" and loses the address.
- Minor: a called-off party shows "link expired", and its test fakes a response the API never sends. Also: no web entry point to /party/new; Enter in the question field creates the party; saved answers to a removed question block any RSVP change.

## Tests I ran (cloud, on oracle/plparty as it is)
`pnpm install --frozen-lockfile` stopped with "Ignored build scripts" (esbuild, sharp). The modules were already there, so I carried on. Then `pnpm --filter '@tonightly/mobile^...' --filter '@tonightly/web^...' run build`: pass.
- web: typecheck pass, lint pass, test pass (Test Files 15 passed (15), Tests 156 passed (156))
- mobile: typecheck pass, lint pass, test pass (Test Files 24 passed (24), Tests 406 passed (406))
- API database tests: not run (no Docker here). The API is unchanged on this branch.
- Rules: no mentions of the AI vendor, no hard-coded paths and no secrets in the diff; commits are by Jenga Labs; main is untouched.

## Founder said
nothing

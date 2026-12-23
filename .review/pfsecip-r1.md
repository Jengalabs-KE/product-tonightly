Round: 1
Findings: 7
Blockers: 0
Majors: 1
Minors: 6 (3 minor, 3 low)
Tests: pass
Verdict: one major to settle, then ready

Reviewed: `origin/claude/rate-limit-audit-e7si7i` (e04edbce5) merged with `origin/main` (06399e11c), no conflicts. The merge was local and not pushed. Main has no `apps/api/src/lib/link-misses.ts`, so this covers what the branch adds to `oracle/pfsecmd` (commit 92f19520d).

## Findings
1. [major] apps/api/src/modules/guests/routes.ts:696 The guest routes do not hold the wrong-code limit when requests arrive together. `guardLinkMisses` checks the count first and adds the miss afterwards, so requests in flight at once all pass the check. Measured: with 5 tries left, every wrong code in one batch was answered; the previews, tried the same way, gave exactly 5 answers and refused the rest. After the batch the address is shut, as it should be. Harm is small: the general read limit (600 a minute) still holds and codes are about 58 bits. The gap is on main too and this branch does not make it worse. It is rated major because the brief says a caller must not escape the limit, and the branch edits this function. Fix: use the take-first, give-back way of `countingLinkMisses` here too, with `link_gone` as the code that keeps the miss, and copy the previews' "sent all at once" test to a guest route.
2. [minor] docs/ops/STAGING.md:337 and :371 The runbook leads to a deploy that leaves the old fault in place. Line 337 says a plain deploy leaves the fixed link running. That is true, but the running link still points at the old port, so all its visitors keep sharing one address and one sign-in limit (30 codes an hour), with nothing said. Line 371 names only the quick link's profile. The hand-over has the right command; the runbook does not. Fix: say in both places that the first deploy after this change needs the profile of the link in use.
3. [minor] infra/staging/deploy.sh:76 Nothing stops or warns about a public link with `GUEST_GATEWAY_SECRET` empty. Guests then share every limit: measured, 60 previews a minute for everyone together, and once the shared 6,000 wrong codes are used, all guests are refused until the hour ends. The API logs one line at start, which is easy to miss. Fix: require it next to `STAFF_GATEWAY_SECRET` when a link profile is on, or print a warning.
4. [minor] apps/api/src/config.ts:166 Production and staging start with `TRUST_PROXY` unset and say nothing. No caller can choose an address in that state, but everyone behind the front door shares one, so they share the sign-in limit. Staging sets it in the compose file. Older than this branch. Fix: a line in `configWarnings`, for production too.
5. [low] apps/api/src/config.ts:37 The comment says the first forwarded address is used. The code uses the last, and the last is the safe one. Fix the comment, so nobody sets up a front door from it.
6. [low] apps/web/app/(guest)/_lib/server.ts:39 and party/_lib/server.ts:22 The comments still say all previews count against one address. With the secret that is no longer true. Open since the pfsecmd review (its finding 6).
7. [low] apps/api/src/lib/limits.ts:88 Many phones on one mobile network can share one address, and ended or switched-off links count as wrong codes, so a crowd opening an old link could use up the 60. The hand-over names the shared address but not that ended links count. Accept it for now and watch it at the first big night.

## The musts
- **A caller cannot choose their own address: met.** Run through the real link command, the real front door file, the API server and the web server, with visitors on separate addresses. 60 wrong codes, each naming a different made-up address, all counted against the real visitor; the 61st was refused. Naming one of our own machines, repeated headers, other address headers and a wrong or nearly right secret changed nothing. Pages and guest calls that pass through the web app counted the visitor, never the address they named.
- **A caller cannot escape the limit: met on previews, not on guest routes** (finding 1). A visitor cannot get the larger shared limit by any header tried. IPv6 is counted per /64. Signing in does not get round it.
- **Visitors behind one front door are never all shut out: met when the settings are in place.** With one visitor shut out, the next visitor on the same link was answered. Not fully met with the secret missing (finding 3) or the link not replaced (finding 2).
- **The setting is stated and safe when missing: met, with a gap.** The hand-over, the runbook and the template name `GUEST_GATEWAY_SECRET`. Missing: production refuses to start, staging starts with a warning, and the address header is ignored. Too short: refuses to start. The gap is finding 3.

## Checked and fine
- The three conflicts the branch settled in the phone app follow the pfsecmd review: an account waiting to be deleted goes to "Keep my account" before main's move-in runs.
- The front door is replaced on each deploy, which a mounted file needs. Port 8081 is not published.
- The hand-over's worry about IPv6 visitors on the fixed link does not arise as configured: the link listens on IPv4 only.

## Tests, on the merged code
- API, real database, 26 files (the changed ones and every file that uses links): 108 + 115 + 74 + 31 + 28 + 33 = 389 passed, 0 failed
- Web, guest pages: `Test Files 29 passed (29)`, `Tests 313 passed (313)`
- Console: `Test Files 1 passed (1)`, `Tests 3 passed (3)`
- Phone, onboarding, shell and Me screens: `Test Files 26 passed (26)`, `Tests 387 passed (387)`
- `infra/staging/test-front-door.sh` with the Caddy version staging uses (2.10.2): 17 ok, 0 FAIL
- `infra/staging/test-staging.sh`: 117 ok, 0 FAIL
- Type check of API, web, console and phone: clean. Lint of the changed API files: clean.
- 8 probes of my own, not committed.

## Not checked
- The live server, a live link and a real phone. Whether the secret is set on the server. What the quick link's provider writes as the visitor's address.
- The full suites, by the lean-testing rule.

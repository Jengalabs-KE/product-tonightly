# Review: pguest, round 1

Round: 1
Findings: 12
Blockers: 0
Majors: 2
1. [major] apps/web/app/(guest)/_components/guest/Parts.tsx:81 In Simple mode, a guest who picks a place and then taps "I can't make it" cannot come back on that same place. The page still shows that place as "Picked" (green tick, aria-pressed true) while the guest is out. The page says "Tap a place if that changes", but tapping the picked place does nothing (`o.picked ? undefined`). In a plan with one place, the guest can never say they are in again; with two places they must pick the other place first. Reproduced against the mock at 390 px: the guest picks Saffron Yard, taps "I can't make it", then taps Saffron Yard again; they stay out and "you-cant" still shows. Fix: when `you.state !== "in"`, show the place as not picked and let a tap send `vote(pitchId, "in")`. Or have the API clear the pick on "out". Add a Playwright test for "can't, then I'm in on the same place".
2. [major] apps/web/app/(guest)/_lib/guest/contract.ts:1 The goal says the page "works on the real guest-token routes". It does not, because those routes do not exist: `packages/contracts` and `apps/api` have no `/guest/plans/*` routes, and G2 (oracle/p11schema) has only the SQL card function. The routes in contract.ts are proposed. Every check ran on the local mock. In production today, every `/p/<code>` link falls back to the earlier phone-and-code page, so no real guest sees v2. Nothing breaks, but the goal is not met. The builder said so plainly. Fix (a decision for the orchestrator or Nilay, outside this part's folder): G3 builds the five routes to this contract, preferably first written into `packages/contracts`. A follow-up part then runs the page and its Playwright suite against the real API. Until then, record this part as "built on the mock", not done.
3. [minor] apps/web/app/(guest)/_lib/guest/contract.ts:134 `isDecidedStatus` includes `happened`, so a plan that already took place shows "It's on." with "I'm coming" and "I can't make it" buttons. Tapping one fails with "This plan is locked, so votes are closed." Fix: show `happened` as the "This plan has ended" message, or as read-only with no buttons.
4. [minor] apps/web/app/(guest)/_components/guest/GuestApp.tsx:100 Polling race. If a 15-second poll starts just before a tap and returns after it, the poll's older card replaces the newer one (`busyRef` is null by then). The guest's pick or vote can flip back on screen for up to 15 s. Fix: number each request and drop a poll answer that started before the last change.
5. [minor] apps/web/app/(guest)/guest-api/[code]/[action]/route.ts:29 Join with a cookie that is still good: if the card check fails because the API is briefly down, the route joins a second guest and replaces the cookie. The organiser then sees an extra "Guest" and the first guest's answers are orphaned. Fix: create a new guest only when the old token is refused (`bad_token`); on `unavailable`, return the outage.
6. [minor] apps/web/app/(guest)/_components/guest/GuestApp.tsx:155 Shapes `pick_time` and `pick_both` have no time options; G2's `slots` are not in the contract. A guest on such a plan sees "Which works for you?" with no choices, and the only button is "I can't make it". plan/12 G5 says "the four shapes run on a phone-sized screen". This is a known limit, but the page gives no safe way in. Fix: until slots are built, show the "Are you coming?" panel for those shapes, and add a test.
7. [minor] apps/web/app/(guest)/_lib/guest/contract.ts:70 G2's `plan_guests.join_approved` (a join that needs the organiser's approval) has no state in the proposed contract. A guest waiting for approval would look "invited", with no names and no explanation. Fix: add a waiting state, or a flag, to the contract before G3 builds it.
8. [minor] apps/web/app/(guest)/_e2e/guest-v2.spec.ts:142 plan/12 G5 sets a limit: from link to "I'm in" in one tap and under 300 KB. The test allows 600 KB uncompressed, and the hand-over measures 312 KB on the wire, so the limit is neither met nor tested. Fix: test the transfer size against 300 KB. Drop the two root-layout fonts on guest pages; that file is outside this folder, so the orchestrator assigns it.
9. [minor] apps/web/app/(guest)/_lib/guest/contract.ts:100 `isGuestCard` is strict: a field sent as missing instead of null fails the whole card. If G3's answer differs from this contract by one field, every link shows "We can't open this right now" with no fallback to the earlier page. Fix: G3 adds a contract test that feeds its real card through `isGuestCard`, or the page treats a malformed card as `unsupported` (fallback).
10. [minor] .handover/pguest-build.md:2 The build ran on Sonnet 5.5. CLAUDE.md rule 4 says Opus for feature builds, and plan/12 names Opus for G5. This is a process point for the launcher, not the code.
11. [low] apps/web/app/(guest)/README.md:3 The README names a branch that names the AI vendor, against decision 146 and CLAUDE.md rule 8. Fix: drop the branch name.
12. [low] apps/web/app/(guest)/README.md:28 The README hard-codes one machine's browser path (`/opt/pw-browsers/chromium`). Fix: write "PW_CHROMIUM=<path to a local Chromium>".
Tests: pass
Verdict: fix needed

## What was checked

Round 1 was earned (decision 144 (6)):
- Done when has a test per line. The builder's self-check names a Playwright and a vitest test for each line.
- Full tests and lint, with output: web typecheck, lint, vitest (184) and Playwright (20) are pasted in the hand-over. Only `apps/web` changed, so that is the whole scope.
- Self-check and known limits: both are in the hand-over.

Checks I ran on the branch as it is (1bc2312, cloud container):
- `pnpm install --frozen-lockfile`: done (only the "ignored build scripts" notice).
- `pnpm --filter "@tonightly/web^..." build` (workspace packages): pass.
- `pnpm typecheck` (apps/web): pass, no errors.
- `pnpm lint` (apps/web): pass, no output.
- `pnpm test` (apps/web): `Test Files 17 passed (17)`, `Tests 184 passed (184)`.
- `pnpm build` (apps/web, next build): pass.
- `PW_CHROMIUM=/opt/pw-browsers/chromium npx playwright test -c "app/(guest)/_e2e/playwright.config.ts" --trace off`: `20 passed (12.9s)` at 390 and 1440.
- No CI (rule 11). No database tests, because no package with a database changed.

Done when:
- A guest votes In / Maybe / Pass without signing up: holds on the mock (Playwright and vitest). Not run on real routes, because none exist (finding 2).
- A wrong or expired token shows the message and no plan data: holds. Checked the page source and title, a token swapped mid-session, a malformed cookie, another plan's token and an unknown link.
- The page matches the prototype: `v2-simple-choose-390-light.png` matches `design/prototype-v2/shots/guest-light.png` in structure, copy and sizes. Place photos are replaced by a "No photo yet" tile; the builder disclosed this.
- The build brief's own "Rule" lines are not in this repo, so I checked against the review brief, plan/12 G5, docs/product/04 and the G2 migration.

Probes against the mock (port 5187, my own PID, stopped afterwards):
- Refused as they should be: a "love" vote, an unknown pitch, "maybe" in Simple mode, a body over 2 KB, a 41-character name, a cross-site call (403), a text/plain body, and a vote on a locked plan.
- A control character in a name is cleaned to a space.
- A second join in the same browser returns the same guest.
- A guest who is out gets no names.
- Open-vote totals show only after the guest's own vote.
- The token cookie is httpOnly and never in a response body.
- The mock is gated by two variables.
- The API's 404 `not_found` makes the page fall back to the earlier page.
- No secrets, client data or `main` changes in the diff.

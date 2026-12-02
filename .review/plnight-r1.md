Round: 1
Findings: 11
Blockers: 0
Majors: 0
1. [minor] apps/web/app/(consumer)/night/_night/NightView.tsx:166 The night page says "Everyone pays <plan organiser's name> from their own M-Pesa". The money goes to whoever paid the bill (the Square up collector), who may not be the plan organiser, so a payer can be told to pay the wrong person. The phone has the same idea without a name at apps/mobile/src/features/night/screens/Night.tsx:319 ("Pay the organiser"), which was there before this branch. Fix: say "Pay whoever paid the bill", or name the collector once a Square up exists.
2. [minor] apps/web/vitest.config.ts:5 The 66 web night tests (Square up sums, the I-paid tick, no-access) are not in `pnpm --filter @tonightly/web test` or the lean turbo check, so a regression in the money maths would go unseen. They run only with `-c "app/(consumer)/night/vitest.config.ts"`. The builder says so and could not edit this file. Fix: add `app/[(]consumer[)]/night/**/*.test.{ts,tsx}` to include and `esbuild: { jsx: "automatic" }` (file owner or the Mac merge).
3. [minor] apps/web/app/(consumer)/night/_night/SquareUpPage.tsx:77 When creating a Square up fails with 409 ("already has a Square up": someone else shared one, or a reply was lost), the page keeps the setup form and the "Start over first" message, and every retry fails the same way. The phone reloads and shows the existing one. Fix: on a failed create, call load() (or getSquareUp) so the existing Square up shows.
4. [minor] apps/web/app/(consumer)/night/_night/SquareUpPage.tsx:50 The page reads again only while a Square up is open. A payer who opens Square up before the collector has shared it stays on "Work out your share" and never sees the real split or the I've-paid button until they reload. The phone polls in every state. Fix: poll while su is null too.
5. [minor] apps/mobile/src/features/night/data/homeSafeTell.ts:43 Every failed "I'm home safe" call counts as "couldn't reach Plansy". That includes the route's own refusals: 409 when the plan was called off, 403/404 when the person left it. The phone shows the wrong message and retries every minute for good. Fix: treat a 4xx (other than 408/429) as final, say why, mark the tap as settled and stop the retries; add a test.
6. [minor] apps/mobile/src/features/night/data/homeSafeTell.ts:44 "I'm home" no longer posts "I'm home safe." in the plan chat, and the nightHomeSafe route sends no notification. So the crew learns about it only if they open the night card, which weakens a safety feature. The builder flags this. Fix: Nilay to decide whether to keep a chat line or have the route send a notification.
7. [minor] apps/mobile/src/features/night/logic/links.ts:51 Bolt and Little open their home pages without the venue (same in apps/web/app/(consumer)/night/_night/links.ts:43). Done-when asks for ride buttons that open the right deep link with the venue's place; only Uber and the map links do that. Disclosed and told to the person on screen. Fix: record it as an accepted limit in the brief, or use a documented drop-off deep link if Bolt or Little publish one.
8. [minor] apps/web/app/(consumer)/night/_night/NightPage.tsx:99 tap() has no ref guard, so a double click before re-render sends nightHere or nightHomeSafe twice (the server keeps the first time, so no harm to data). Done-when says the route call goes "once". The phone has the guard. Fix: add a useRef guard like the phone's, plus a test.
9. [low] apps/web/app/(consumer)/night/_night/load.ts:86 The saved night card in localStorage (friends' first names, venue, time) survives sign-out on a shared computer for up to 7 days. Disclosed. Fix: clear tn.night.v1 and tn.night.travel.v1 at sign-out (session code owner).
10. [low] apps/mobile/src/features/night/README.md:1 "Did you go?" (nightWent) is used on neither app, though plan/13 V5 lists it. It is not in this brief's Done-when; both hand-overs say so. Fix: put it in OPEN-ITEMS.
11. [low] .handover/plnight-web.md:1 Both builders pasted only the summary lines of their test runs, not the output, and both hand-overs name branches with the vendor word (assigned by the orchestrator; CLAUDE.md rule 8, decision 146). Fix: orchestrator wording and branch names.
Tests: pass
Verdict: minors only

## Round 1 earned (decision 144 (6))
- The brief has a Done when with a test for each line: yes (quoted in the review brief).
- The builders ran the full tests and lint: yes for both apps (summary lines pasted, see 11). The web night suite runs only on its own config (see 2).
- Self-check against the brief, with known limits: present in both hand-overs.

## Checks I ran (cloud container, branch at a634d47)
- pnpm install --frozen-lockfile (it ends on ignored esbuild/sharp build scripts, as on main); built analytics, fixtures, geo, huddle-engine, ranking, ui-web.
- apps/mobile: `vitest run src/features/night`: 5 files, 100 tests passed. `pnpm --filter @tonightly/mobile typecheck` exit 0, `lint` exit 0, `test`: 24 files, 421 tests passed.
- apps/web: `vitest run -c "app/(consumer)/night/vitest.config.ts"`: 2 files, 66 tests passed. `pnpm --filter @tonightly/web typecheck` exit 0, `lint` exit 0, `test`: 13 files, 139 tests passed.
- Not run: the API database tests, e2e walk and Maestro flow (no Docker or simulator here). Web build not re-run.

## Done when, line by line
- Night card from the real route, offline card with no network: holds (phone getNight and plan routes through the typed client; the saved card opens and makes no night call; web the same through localStorage).
- Leave now at the right time for the trip time, set clock: holds (logic/leave.ts and web card.ts leaveState; tests at 20, 45 and 90 minutes).
- Directions and ride deep links with the venue, no paid API: holds for Google, Apple and Uber; Bolt and Little open without the venue (7). No paid API is called.
- We're here and home safe send once, a failed call shows an error and can be retried: holds on the phone (ref guard, server keeps the first time); web lacks the guard (8); home-safe errors are misreported (5).
- Square up even and by item, shares add up: holds. Shares are whole shillings and add up to the bill rounded up to the shilling plus the tip; the server recomputes with B23 and the client copies are drift-tested against services/payments.
- The organiser sees the I-paid tick, nothing starts a payment: holds (15 s poll; noPayments.test.ts checks the route table and the source; only mark_paid by the payer, enforced again by the server).

## Probes that did not break it (money and access)
The payer sends confirm, waive or remind for themselves, and the server refuses (only the collector). A non-collector creates with themselves not first, and the server refuses. A split member outside the plan, refused. A double tap on share, I've paid or remind, guarded. A settled Square up hides the number. A stranger on the web gets no_access with no plan data. A removed member gets 403 (no access). Travel time out of range (0, 500, NaN) is cleaned. A Square up start-over after someone paid, refused by the server and hidden on screen. No STK, till, card or PIN code in either folder.

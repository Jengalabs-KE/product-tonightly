Check: 2
Fixed: 1
Still open: 0
Tests: pass

Scope: only the fix3 fix (`git diff 07152bd 9d83b34`: apps/api/src/modules/linkouts/visitor.ts, apps/api/test/contract/linkouts.test.ts, .handover/pllo-fix3.md) and its tests. Checked against round 2's one major (.review/pllo-r2.md finding 1) and the two majors the earlier check (this file at 84352a4) left open. Round 2's major is now closed: real people (Bearer, `v`, and the cookie a `v` tap sets) are not capped, made-up visitors still are.

Open items from the earlier check:
1. Fixed: a `v` person's later taps were capped again. A cookie set from a valid `v` now carries flag 1, signed inside its HMAC (visitor.ts:64-68, 112-113), and a flag-1 cookie reads as verified (visitor.ts:105), so `networkKey` is null and no cap applies. Test: linkouts.test.ts "25 `v` people on one IP, each with the cookie an earlier `v` tap set, still count in full on a second listing (with and without `v`)": 25, passes. My probe E: one `v` across 5 IPs and 3 listings, then its cookie from a sixth IP, counts 1 per listing.
2. Fixed: a cookie value replayed as `?v=` skipped the cap. Cookies sign `linkout-c|id|exp|flag`, `v` tokens sign `linkout-vt|id|exp` (visitor.ts:37-39), and the part counts differ (4 and 3), so neither parses as the other. Tests: "a cookie value replayed as `?v=` is not a valid `v`: 50 cookie-less taps replayed still count 21" and "a `v` token is not a valid cookie value either", both pass. My probe C also tried a `v` re-shaped as a cookie with flag 0 and flag 1, a flag-1 cookie re-shaped as a `v` (30 times from one IP: 21), and a flag-1 signature on another id: all rejected.

Attacks the brief asked for (temporary probe file, deleted, not committed):
- Flag tampering: a flag-0 cookie with its flag set to 1 is rejected and gets a fresh cookie; 50 such cookies from one IP count 21 (probe A).
- Upgrade of a flag-0 cookie: a made-up visitor cannot get flag 1. The upgrade needs a valid `v` whose id equals the cookie's id, and only account hashes are ever signed as `v`. 50 made-up cookies each sent with one real `v` (someone else's) got no new cookie and stayed under the cap (probe B).
- Shared or replayed `v` link: round 2 minors 2 and 3 still hold. Friends with their own cookies on a shared `v` link count separately and their cookies are not upgraded (probe F, and the existing test "friends with their own cookies on a shared `v` link count separately ..."). A friend with no cookie still merges into the sharer, as accepted in round 2: an undercount, never an inflation.
- Bearer people: 30 signed-in people tapping twice on one IP count 30, get no cookie, and Bearer wins over a made-up cookie (probe G). After sign-out a plain tap is a new visitor, because Bearer taps never set a cookie. That is unchanged since round 1, and a browser following a link does not send Bearer anyway.
- One `v` or one verified cookie across IPs or listings: counts once per listing per target per day (probe E). It cannot be multiplied: every copy carries the same id.
- Required by round 2: 30 `v` people on one IP count 30, 30 cookie-less taps from one IP count 21 (probe I and the existing test "people who can't be made up are not capped ..."). The memory store only; see the database note below.

New findings (none blocker or major):
1. [minor] apps/api/src/modules/linkouts/visitor.ts:102-106 A person whose browser already holds a flag-0 cookie (they tapped a plain or shared /out link in the last 24 hours, before their app or web session put `v` on links) stays capped for that cookie's life, even when every later tap carries their own valid `v`. The cookie wins and its id differs from the `v` id. Probe H: 25 such people on one IP, each tapping with their own `v`, count 21. This is the cost of round 2 minor 2's order (cookie before `v`), not new in fix3, and it needs a crowd of 21+ on one network who all tapped a plain link first. Fix: a choice for Nilay. Either prefer a valid `v` over a flag-0 cookie and re-mint the cookie with the `v` id (then a friend with a guest cookie who opens a shared `v` link merges into the sharer: an undercount only), or keep the order and note it in OPEN-ITEMS.md. Test: 25 people with flag-0 cookies tapping with their own `v` on one IP.
2. [low] apps/api/src/modules/linkouts/visitor.ts:105,112 The upgrade path (`vId === cookie.id` on a flag-0 cookie) cannot happen: flag-0 cookies are only ever minted with a random id (line 111), and old 3-part cookies no longer parse. The hand-over's "an old flag-0 cookie is upgraded" describes no real case. Harmless. Fix: drop the branch, or say in the comment that it is a safety net.
3. [low] apps/api/test/contract/linkouts.test.ts:211-213 The forged-cookie test still builds a 3-part value, so since the format change it fails on shape, not on the signature, and no committed test flips the flag from 0 to 1. Probe A shows both hold. Fix: forge `id.exp.0.<zeros>` and `id.exp.1.<flag-0 sig>` in that test.
4. [low] .handover/pllo-fix3.md:23 Cookies issued before this change stop parsing, so on the day it ships a returning visitor gets a new id and can count twice on a listing. Known and stated by the fixer. Fix: none needed; ship it at a quiet hour or accept one day's overlap.

Tests I ran (cloud session, on the branch as it is at 9d83b34; see the end for the database test):
- apps/api `vitest run test/contract/linkouts.test.ts` in memory (a temporary config without the database global setup, not committed): passes, 25 of 25. With my probe file alongside: Test Files 2 passed (2), Tests 33 passed (33).
- apps/api `tsc --noEmit` (after building packages/geo and packages/huddle-engine): pass, no output.
- `eslint src/modules/linkouts test/contract/linkouts.test.ts test/contract/linkouts-db.test.ts`: pass, no output.
- test/contract/linkouts-db.test.ts: being tried now (Docker started; the local Supabase database is pulling).

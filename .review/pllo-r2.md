Round: 2
Findings: 8
Blockers: 0
Majors: 1
1. [major] apps/api/src/modules/linkouts/visitor.ts:82 The per-network cap of 20 is applied to every visitor, including signed-in accounts (Bearer) and app-signed `v` tokens, which nobody can make up. So the round 1 major (different people on one network counted as fewer) still happens once a crowd passes 20: 30 real signed-in accounts tapping one venue link from one IP (campus or office Wi-Fi, a Safaricom carrier-NAT address) count 21. I checked this through the routes with the database store (30 accounts made with signIn -> 21) and with Bearer, `v` and cookie visitors in the unit setup (21 each). The test at apps/api/test/contract/linkouts.test.ts:221 asserts it: 50 distinct `v` people -> 21. This is the H9 income number, and a popular Nairobi event will hit it in normal use. Fix: cap only the visitors anyone can make up. Return `networkKey: null` (no cap) when the id comes from a valid Bearer token or `v` token, and keep the cap for cookie and new visitors. Tests: 30 signed-in people on one IP count 30, and 30 cookie-less taps from one IP still count 21 (memory and database store).
2. [minor] apps/api/src/modules/linkouts/visitor.ts:67 The `v` token is trusted before the visitor's own cookie. A signed-in web user who copies a Tickets link (with their `v`) into a group chat makes every friend count as them, even friends who already have their own `lo_v` cookie. Checked: the sharer plus 3 friends, each with their own cookie and IP, count 1. Fix: order Bearer, then cookie, then `v`. Test: friends with their own cookies on a shared `v` link count separately.
3. [minor] apps/api/src/modules/linkouts/visitor.ts:69 A tap that `v` identifies sets no cookie. If the same browser later taps a link without `v`, it gets a fresh id, so one person counts 2 (checked). Fix: when `v` is valid and there is no valid cookie, set `lo_v` with the `v` id. Test: a `v` tap, then a plain tap from the same cookie jar, counts 1.
4. [minor] apps/api/src/modules/linkouts/index.ts:111 `requireStaff` checks that the session is live, but not the account. A staff member whose account is suspended, or deleted, but whose session was not revoked still reads the counts. Checked: 200 for live, suspended and deleted staff. The shared route path (lib/http.ts resolveAuth) refuses both. Fix: join public.users as resolveAuth does (`u.deleted_at is null`, status not suspended), or reuse resolveAuth. Database test for both.
5. [minor] apps/api/src/modules/linkouts/pg-store.ts:32 The "already counted" check looks only at the visitor's current network. A person counted from network A who taps again from network B, where B is at its cap, adds an overflow count. Checked: 21 -> 22 for one known person. The memory store (packages/analytics/src/linkouts.ts:117) does the same. Fix: first look for the visitor's key under any network for that listing, target and day, and only then apply the cap. Test for both stores.
6. [minor] apps/api/src/modules/linkouts/visitor.ts:80 For IPv6 the network is a /64 (ipKey's default), but home, office and VPS allocations are often a /48 or a /56. So one holder gets 21 counted taps per /64 per listing and target per day. Checked: three /64s in one /48 -> 63. This is a forged input, not normal use. Fix: `ipKey(ip, 48)` for the network key, plus a test.
7. [minor] apps/api/src/modules/linkouts/linkouts.sql:1 The tables are outside supabase/migrations, and the database test applies this file itself, so no test catches a merge that adds `mountLinkouts` (whose default store is now PgLinkoutStore) without the migration. If that happens, every tap redirects but nothing is counted, and the failure is only logged. Fix: the merge moves the file into supabase/migrations as one step with the app.ts line, and the database test stops applying it by hand. Record both in MERGE-QUEUE.md or OPEN-ITEMS.md (round 1 item 8 is still open for the same reason).
8. [low] apps/api/src/modules/linkouts/pg-store.ts:28 Visitor rows older than two days are deleted only when a new tap is written, so on a quiet day they stay longer than the "two days only" the module comment promises. The delete also runs inside every tap's transaction. Fix: move it to the worker's daily retention sweep, or say "about two days" in the comment.
Tests: fail
Verdict: fix needed

## Notes for the orchestrator

Round 1 fixes checked against .review/pllo-r1.md. Each has a fix and a test, and the tests pass:
- 1 major (one IP = one person): fixed for small groups (account, signed `v` token, signed `lo_v` cookie; IP never the visitor). Above 20 people it still undercounts: finding 1 above.
- 2 major (memory only): fixed. PgLinkoutStore is the default, with upsert counts, `insert ... on conflict do nothing` de-duplication and an advisory lock per listing, target and day. Database tests show counts survive a new store and two stores share one count. The migration still has to be put in place: finding 7.
- 3, 4, 5, 6, 7, 9: fixed with tests. 8 (wiring, contracts, client links): not in the fixer's files, so it is listed in .handover/pllo-fix1.md for OPEN-ITEMS.md and is still open.

Tests I ran on oracle/pllo at 157885a (cloud session; I started Docker and the local Supabase stack, built tonightly_api_test as a copy of the migrated postgres database, and unset a TEST_DATABASE_URL in this container that pointed at another project's database):
- apps/api `tsc --noEmit`: pass. apps/api `eslint .`: pass.
- apps/api FULL `vitest run`: Test Files 16 passed (16), Tests 174 passed (174), including linkouts.test.ts and linkouts-db.test.ts.
- packages/analytics `tsc --noEmit`: pass. `eslint .`: pass.
- packages/analytics FULL `vitest run`: Test Files 1 failed | 3 passed (4), Tests 1 failed | 41 passed (42). The one failure is plan.test.ts "covers every event named in docs/product/18" (missing buzz_label_shown). I ran it on main at 59b2c2153 and it fails the same way there (1 failed | 38 passed), so this branch did not cause it. That failure is the only reason the line above says fail; every link-out test passes.
- Not run: the repo-wide turbo command. I ran the two touched packages in full instead.

Attacks tried (23, in temporary test files I deleted afterwards; nothing of them is committed):
- Off-record redirects with `to`: a look-alike subdomain, user@host, protocol-relative, backslash, a path that embeds our host, http downgrade, another port, javascript:, a percent-encoded dot, a tab. All 400.
- Map and ride values: `ride` with `to`, an unknown ride app, and duplicate `map`/`ride` values (the first value decides; never off our fixed hosts).
- 8 forged cookie variants: upper-case id, extra part, changed or far-future or negative expiry, upper-case signature, 300 characters, missing signature. Each got a fresh cookie, never trusted.
- Plus: crowds on one IP (Bearer, `v`, cookie), a shared `v` link, a person changing network, IPv6 neighbours, a `v` tap followed by a plain tap, suspended and deleted staff, and 30 real accounts through the database store.
- Results: no open redirect, nothing off the record's host or our fixed map and ride hosts. Findings 1 to 6 come from these attacks.

Rule checks asked for in this brief:
- No open redirect: held (above).
- No raw user id stored: held. Stored keys are HMACs, salted with API_HASH_KEY, of the day and the visitor id, and of the day and the network. The `v` and cookie ids are a salted hash of the account or a random value. The tests dump the stores and look for raw ids.
- Counts de-duplicated per day: held for one visitor on one network. It double-counts a person who changes network at the cap (finding 5) and undercounts real crowds (finding 1).
- Zero spend: held. No new dependency, no paid service.
- No main changes, no secrets, no hard-coded paths, and no AI vendor name in the fix diff. The fix changed only files inside its list.

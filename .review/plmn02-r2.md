Round: 2
Findings: 3
Blockers: 0
Majors: 0
1. [minor] apps/api/test/contract/linkouts.test.ts:227 No test refuses a truncated auth tag. The only guard is the exact-length check at visitor.ts:47 (`buf.length !== 44`). Node does not refuse a short tag by itself: a throwaway script on Node v22 shows `setAuthTag` accepts the first 12, 8 or 4 bytes of a real tag and decrypts. If that one line is ever loosened, a 4-byte tag (about one in four billion per guess) would pass and no test would fail. The code today is right (probe: 12-byte and 4-byte tags are refused). Suggested fix: add the truncated-tag cases (sealed part cut to 40 and 32 bytes) to the altered-token test, or pass `{ authTagLength: 16 }` to `createDecipheriv` so Node enforces it too.
2. [low] apps/api/src/modules/linkouts/visitor.ts:30 The comment says "Any change to either part fails". Some changes do not: a leading zero on the expiry (`exp` → `0exp`, the regex allows it and `String(Number(...))` drops it), `=` padding, or a space inside the sealed part (Node's base64url reader skips it) are all accepted as the same user (probe). No harm: the id and expiry are unchanged and the tag is still checked. Suggested fix: say "any change to the id or expiry fails", or refuse a leading zero and non-canonical base64url.
3. [low] apps/api/test/contract/linkouts.test.ts:200 The test title says the two taps "count once", but its first pair is on two Nairobi days and asserts 2; only the second pair counts once. The comments explain it, the title does not. Suggested fix: retitle, for example "a `v` link and a Bearer tap count once per local day, also across UTC midnight".
Tests: pass
Verdict: minors only

## Round 1 major: fixed

Round 1 finding 1 (signed-in id keyed on the UTC day, so one person counted twice in one Nairobi day) is fixed. `accountId` (visitor.ts:62) no longer takes a day. The stored key `linkout|${day}|${id}` (visitor.ts:94) carries the listing's local day, so one person is one key per local day whatever the UTC date.

Attacks re-run (throwaway tests added to linkouts.test.ts, run, then removed; not committed):

- Bearer taps at 2026-12-02T22:00Z and 2026-12-03T07:00Z on a Nairobi listing: count 1. The fix's own test (linkouts.test.ts:191) shows the same.
- A `v` minted at 2026-12-02T22:00Z (UTC day 2), used at 2026-12-03T07:00Z (UTC day 3), plus a Bearer tap and a freshly minted `v` at the same time, all Nairobi 3 Dec: count 1.
- A `v` tap at 2026-12-02T21:30Z (00:30 on the 3rd in Nairobi) and a Bearer tap at 2026-12-03T20:00Z (23:00 on the 3rd): count 1.
- West of UTC (America/New_York listing): Bearer at 2026-12-02T23:00Z (18:00) and 2026-12-03T03:00Z (22:00 on the 2nd, past UTC midnight), plus a `v` tap: count 1. A tap at 2026-12-03T06:00Z (01:00 on the 3rd in New York) counts again: 2. Right.

Round 1 finding 2 (`v` and Bearer disagree after UTC midnight) is fixed with it: both now carry the same stable id, so any old or new `v` and the Bearer token give one key per local day.

## The second Done-when line

Round 1 finding 2 suggested a test: "a `v` minted at 2026-12-02T20:00Z and a Bearer tap at 2026-12-03T05:00Z for the same user count once". In Nairobi those are 23:00 on the 2nd and 08:00 on the 3rd: two local days. Finding 1 sets the rule as once per listing local day, so 2 is the right count, and the builder's reading is correct. Round 1 picked a bad example; its intent (a `v` and a Bearer tap on one local day either side of UTC midnight agree) is what the builder tested in the second half (linkouts.test.ts:209 to :214: `v` at 2026-12-03T22:00Z and Bearer at 2026-12-04T05:00Z, both Nairobi 4 Dec, count once). On the old code those two had different ids (UTC days 3 and 4), so the test does catch the original bug. The builder flagged the reading openly. Not a finding (finding 3 is only about the title).

## Look-for answers

1. The fix does what the major needed and nothing extra. It took round 1's suggested route: a day-free Bearer id, and the same id sealed in `v`. It removed the now-unused HMAC signature (`signToken`, `validId`, `safeEqual` import). `identify`'s signature is unchanged; its one caller (index.ts:146) is untouched.
2. The sealed token, checked in visitor.ts:27 to :75 and by probe:
   - Random 12-byte IV per mint (`randomBytes(12)`, :70). Two tokens minted for one user at the same instant differ in every part (the fix's test at linkouts.test.ts:223 and a probe).
   - Auth tag: checked by `final()` inside the try. Its length is enforced only through the exact total length of 44 bytes (:47). Truncated tags of 12 and 4 bytes are refused (probe). See finding 1 for the missing test.
   - Expiry: bound as authenticated data (:49, :72). Changing it fails (fix's test). Still capped by `validExp` (:34): a token minted two days ahead and one minted 25 hours ago both count as signed out (probe).
   - Malformed input never throws: empty, `.`, `..`, `a.b`, `%ZZ.1`, 201 characters, 13-digit expiry, `-1`, `1e9`, non-base64 characters, a trailing dot. All answered 302 and counted as one signed-out visitor (probe). The parse is inside try/catch, and the expiry regex runs before it.
   - Key separation: the AES key is SHA-256 of `linkout-vt-key|` plus API_HASH_KEY (:32). Every other use takes API_HASH_KEY as an HMAC key with its own message prefix. Different constructions, so no output of one is the key of the other. HKDF would be the textbook choice, but this is sound for a 32-byte-plus secret (config.ts:119 requires 32 characters outside local).
   - No stable id visible: the token holds only IV, ciphertext and tag. The stable id is not in the token as text or bytes (probe).
   - Random IVs with one fixed key: the usual limit is about 2^32 tokens per key. At one token per user per day that is far off; worth knowing if `v` is ever minted per link instead.
3. Stored keys: the in-memory store dump holds neither the account id nor the stable id. One user's keys differ across days (probe). A signed-in id and a signed-out id are both 32 hex characters from HMACs with different prefixes (`linkout-vid|` and `linkout-anon|`), so they cannot collide in practice. Nothing new is logged: the only log line in the module (index.ts:152) logs the kind, target and error message. Change from before: someone with API_HASH_KEY can now decrypt any `v` to the stable id and link that person's tokens across days without knowing the account id. Before the fix, linking needed the key plus the account id. Both need the server secret, so this is not a finding.
4. Old-format tokens (`id.exp.sig`) now have three parts, so they count as signed out. No harm: nothing in apps/ or services/ mints `v` yet (only tests call `mintVisitorToken`), so no old token exists in the wild. Even if one did, it would count as signed out under the per-network cap for at most a day.
5. Rules: no secrets or personal data in the diff (test users are random UUIDs). No change to `main`. The fix's commit messages name no AI vendor. The fix and merge branch names (`claude/plmn02-fix1b-*`) go against decision 146, but the orchestrator assigned them, as it did this review's branch (round 1 said the same).

Round 1 minors 3, 5, 6 and 7 were not part of this fix's diff (6 was handled in fix2 after it). They do not start a new round.

## Checks run

Each run was wrapped in `timeout 900`.

- `pnpm install --frozen-lockfile`: ended with ERR_PNPM_IGNORED_BUILDS (esbuild, sharp build scripts), exit 1, as in round 1. Packages were installed.
- `pnpm --filter @tonightly/geo --filter @tonightly/huddle-engine run build`: done.
- `TEST_DB_REUSE=1 pnpm exec vitest run test/contract/linkouts.test.ts` (apps/api): 1 file, 32 of 32 passed.
- `pnpm exec tsc --noEmit -p tsconfig.json` (apps/api): no errors.
- `pnpm exec eslint src/modules/linkouts/visitor.ts test/contract/linkouts.test.ts` (apps/api): no output, clean.
- Throwaway probes (8 tests in linkouts.test.ts, plus a Node script for tag lengths): all ran as described above, then removed. Not committed.
- `linkouts-db.test.ts`: NOT run (no database here). The batched server database gate covers it.

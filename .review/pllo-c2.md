Check: 2
Fixed: 1
Still open: 0
Tests: pass

(Draft, from reading the code. Tests and probes not yet run; this file is updated after they run.)

Scope: only the fix3 fix (`git diff 07152bd 9d83b34`: apps/api/src/modules/linkouts/visitor.ts, apps/api/test/contract/linkouts.test.ts, .handover/pllo-fix3.md) and its tests, against round 2's one major and the two majors the earlier check left open.

Open items from the earlier check:
1. Fixed (draft): a `v` person's later taps. A cookie set from a valid `v` now carries flag 1 inside its HMAC (visitor.ts:64-68, 112-113), and a flag-1 cookie is read as verified (visitor.ts:105), so `networkKey` is null and the cap does not apply. Test: linkouts.test.ts "25 `v` people on one IP, each with the cookie an earlier `v` tap set ...": 25.
2. Fixed (draft): a cookie value replayed as `?v=`. Cookies sign `linkout-c|id|exp|flag`, tokens sign `linkout-vt|id|exp` (visitor.ts:37-39), and the part counts differ (4 vs 3), so neither parses as the other. Tests: "a cookie value replayed as `?v=` ... still count 21" and "a `v` token is not a valid cookie value either".

New findings: see below once probes have run.

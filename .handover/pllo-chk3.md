# pllo chk3: targeted check of the fix3 fix

Status: finished
Model and effort I ran as: opus, high (attempt 1)

What I did: one targeted check (not a round) of the fix3 fix only (`git diff 07152bd 9d83b34`: visitor.ts, linkouts.test.ts, .handover/pllo-fix3.md). The report replaces .review/pllo-c2.md: Check 2, Fixed 1, Still open 0, Tests pass.

Result:
- Earlier check item 1 (a `v` person's later taps capped again): fixed. The cookie a `v` tap sets now carries a signed flag 1 and is not capped. Test "25 `v` people on one IP ... second listing": 25.
- Earlier check item 2 (a cookie value replayed as `?v=` skipped the cap): fixed. Cookies and `v` tokens use separate signing domains and shapes. Tests "a cookie value replayed as `?v=` ... 21" and "a `v` token is not a valid cookie value either" pass.
- Round 2's one major is therefore closed: real people on one IP count in full; 30 cookie-less taps still count 21.
- Attacks tried in a temporary probe file (deleted): flag flip, parts moved between formats, a made-up cookie with someone else's `v`, a shared `v` link, Bearer second tap and sign-out, one `v` across IPs and listings. None got round the cap or inflated a count. Round 2 minors 2 and 3 still hold.
- New: 1 minor (someone with a guest cookie from an earlier plain tap stays capped for 24 hours even with their own `v`; 25 such people on one IP count 21; a trade-off with round 2 minor 2, Nilay's call) and 3 low (dead upgrade branch, a forged-cookie test that no longer tests the signature, one day of double counts when old cookies stop parsing).

Tests: apps/api linkouts.test.ts in memory 25/25 pass (33/33 with my probes); apps/api tsc pass (after building packages/geo and packages/huddle-engine); eslint on the linkouts module and both test files pass. linkouts-db.test.ts ran against a local Supabase database I started in Docker (TEST_DATABASE_URL, which pointed at another project, unset): both linkouts files together, 33/33 pass, including "30 signed-in people on one IP count 30; 30 cookie-less taps count 21" through the database store. I stopped the stack afterwards.

Self-check against the brief: I read only the fix3 diff and its tests. I touched no code. I committed only .review/pllo-c2.md and this file. The temporary vitest config and probe file are not committed. No main changes, no personal data, no spend, no CI.

## Founder said

(nothing in this session)

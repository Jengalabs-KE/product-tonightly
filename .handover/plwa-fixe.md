Status: finished
Model and effort I ran as: Sonnet 5.5, medium
What I did: Fixed the one open major in .review/plwa-c2.md (item 1: negation lost without an apostrophe). Added apostrophe-less and Swahili negation forms, and all apostrophe-like characters now map to `'`.
Files changed: services/whatsapp/src/venue/reader.ts, services/whatsapp/test/venue/replies.test.ts, .handover/plwa-fixe.md

| Finding | Change | Test |
|---|---|---|
| c2 item 1 [major] negation without apostrophe | reader.ts: NEGATION and NEGATIVE accept `n'?t`, nt, aint, unable, haitakuwa/haitawezekana/haiwezi/haiwezekani; normaliser maps U+2018, U+2019, U+02BC, U+00B4, U+2032, backtick to `'` | "round 2 check fixes": 12 new phrases, request and reminder context (24 cases); they fail on the old reader.ts (24 failed) and pass now |
| c2 item 2 | already fixed | - |
| c2 new minors/low | not touched (brief: majors only) | - |

Tests run and result (through the heavy gate, in services/whatsapp):
- vitest run test/venue: Test Files 5 passed (5), Tests 367 passed (367). With the old reader.ts: 24 failed | 343 passed.
- pnpm test: Tests 842 passed (842)
- pnpm run typecheck (`tsc --noEmit`): exit 0, no errors
- pnpm run lint (`eslint .`): exit 0, no output
(The pnpm "ignored build scripts" warning is the usual install warning.)

Self-check against the brief:
- Each blocker and major has a fix and a test: the only open major is c2 item 1; table above, fails before / passes after.
- No file outside the list changed: only the three files above (git diff --stat).
- Hand-over says Status: finished, committed on oracle/plwa-fixe-a1 (not pushed, server rule).

Known limits: a negation phrased in some other way without an apostrophe or a listed word still depends on the word list; the minors in c2 (wrong booking for typed reply after cancel; friendly "no stress" going to desk) are left open.
What is left or risky: the two c2 minor/low items; flows/ reminder sender must skip isVenueCancelled() bookings (builder's note).

## Founder said
nothing

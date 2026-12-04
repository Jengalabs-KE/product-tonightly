Status: finished
Model and effort I ran as: Sonnet 5.5, medium
What I did: Fixed round 2 finding 1. `ranking.is_sensitive` now matches simple endings both ways (ies/y, s, es, er, ers, ing), whole words only.
Added the missed words to `ranking.sensitive` (migration edited in place) and one test per missed form. Findings 2 to 5 untouched.

Files changed:
- supabase/migrations/20261207121000_pex_05_affinity.sql
- supabase/tests/pex_affinity_test.sql
- packages/ranking/test/db/affinity.test.ts
- .handover/pex32-fix2.md

Wiring files touched: supabase/migrations/20261207121000_pex_05_affinity.sql

How the matching works:
- A longer word matches a listed word with s or es added (as before), and er, ers or ing when the listed word's last word has 4 or more letters. y and ies swap both ways.
- A shorter word matches only when what is left after cutting is long enough: 5 letters for s/es, 6 for er/ers/ing. So "swinger" does not make "swing" sensitive.
- Only the last word of a phrase changes, as before.
- Function rights are unchanged.

Words added:
- faith: ministry, worshipper, worshipping, idd, idd ul fitr, ramadhan, maulidi, maulid, qaswida, holi, prophet, prophetic
- health: adhd, sickle cell
- sex: kuchu, sapphic, msm
- ethnic: luyia, abaluyia, bukusu, maragoli, dholuo, kikamba, ekegusii, gema, wakamba, wakikuyu, waluo, waluhya, wameru, wamaasai
- politics: bunge, rejectfinancebill, gen z
- "luyha" is kept (nothing caught before is lost); "luyia" and "abaluyia" are added beside it.
- "worshipper" and "worshipping" are listed because the doubled p is not a simple ending.

FOR THE ADVOCATE TO CONFIRM: "gen z" (politics).

Tests run and result (own database tonightly_b25_pex32fix2, rebuilt after the migration edit):
- Before the fix: database test `Tests  24 failed | 47 passed (71)`; all 24 new cases failed. The new pgTAP lines were not run before the fix.
- `RANKING_DB=1 pnpm --filter @tonightly/ranking exec vitest run --config vitest.db.config.ts test/db/affinity.test.ts`: pass, `Test Files  1 passed (1)`, `Tests  71 passed (71)`
- `pnpm --filter @tonightly/ranking exec vitest run test/affinity.test.ts`: pass, `Test Files  1 passed (1)`, `Tests  34 passed (34)`
- `supabase test db --remote=<own database> supabase/tests/pex_affinity_test.sql`: pass, `Files=1, Tests=149` ... `Result: PASS`
- `pnpm --filter @tonightly/ranking typecheck`: pass (`tsc --noEmit`, no errors)
- `pnpm --filter @tonightly/ranking lint`: pass (`eslint .`, no errors)

Self-check against the brief:
- Faith forms refused at both doors: one database case each ("an everyday form: organiser ... is refused"), plus an event titled "Test Idd Dinner". All pass.
- Ethnic forms (Wakamba, Dholuo, Bukusu, Luyia, GEMA): one case each, pass.
- Politics forms (Bunge, RejectFinanceBill, Gen Z): one case each, pass.
- Health forms (ADHD, Sickle Cell): one case each, pass.
- Sex forms (Kuchu, Sapphic, MSM): one case each, pass.
- Place "Test Grace Ministry Centre" teaches nothing: case "a place named with an everyday form teaches nothing", pass.
- Shared tag "kuchu-friendly" not learned at either door: case "a shared tag with an everyday form is not learned", pass.
- Other named words and "luyha"/"luyia": pgTAP `is_sensitive` lines, pass.
- Stemming both ways without fragments: pgTAP "ministry" and "worshippers" sensitive; the existing line for the six not-caught words passes unchanged.
- Ordinary live music, organiser and tag still learned: the existing database test, unchanged, pass.
- No file outside the list changed: `git diff --stat` showed only the three files above (plus this hand-over).
- Status finished and committed: this file.

Known limits:
- New over-blocking from the endings (checked with a probe list, not a full dictionary): "adulting" (adult+ing) is the realistic one, e.g. an "Adulting 101" night. Also "sobering", "doctoring", "faithing", "massing", "masser", "holier", "kinking", "drager", "transer", "bishoping", "boraner".
- New over-blocking from the added words: "ministry" (government ministries, or a club brand using the word), "gen z" (many ordinary youth nights), "msm" (also "mainstream media"), "gema" (also a first name), "bunge" (also a surname), "prophet" (band or bar names). An item that hits teaches nothing at all.
- Not caught: doubled consonants and dropped e ("dragging", "praising", "voting"), "genz" written as one word, endings on a word inside a phrase other than the last, and other hashtag forms written as one word.
- A group known only by a brand name still cannot be caught by a word list.
- The match is now a text search over each listed word's spellings instead of one pattern per word. I did not time it on a large database.

What is left or risky:
- Round 2 findings 2 to 5 are not fixed (open items).
- The full test suites, sql-tests and other supabase/tests files were not run (not asked).
- The local test database tonightly_b25_pex32fix2 is left in the shared local stack; a reviewer should build their own.

## Founder said
nothing

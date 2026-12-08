# Hand-over: ps206 review round 1

Status: finished
Model and effort: Opus 5.5 (claude-opus-5-5), effort high
Branch: claude/ps206-rev1-a1-rt4lts, started from origin/oracle/ps206 at 7e48bfce (merge base with main 9c124f40)
Report: `.review/ps206-r1.md`. 12 findings: 0 blockers, 4 majors, 7 minors, 1 low. Tests: pass. Verdict: fix needed.

## Round 1 earned (decision 144 (6))
- Build brief "Done when" with a test per case: yes (the build brief's summary in the review brief lists one test per line).
- `.handover/ps206-build.md` has pasted output of the touched tests: yes ("338 passed, 49 skipped", "33 passed (33)", typecheck and lint exit 0).
- Self-check against the brief: yes, one line per Done-when item.
- Known limits: yes, a section with seven items.
Round 1 was earned.

## Tests I ran (targeted, no database, no Docker, no GitHub Actions)
- `services/discovery`: `uv sync` (ok), then `timeout 900 uv run pytest tests/test_ps206_event_sources.py tests/test_adapters.py tests/test_b26lite.py tests/test_clean_and_score.py tests/test_cheap.py tests/test_plb26b_parsers.py tests/test_cli.py`
  `224 passed, 10 skipped, 1080 warnings in 2.51s`
- `pnpm install --frozen-lockfile`: installed. It exits non-zero only for "Ignored build scripts: esbuild@0.25.12, esbuild@0.27.7, esbuild@0.28.2, sharp@0.34.5".
- `pnpm --filter @tonightly/geo --filter @tonightly/huddle-engine run build`: exit 0.
- `TEST_DB_REUSE=1 pnpm --filter @tonightly/api exec vitest run test/submissions/personal-pay.test.ts`
  `Test Files  1 passed (1)` / `Tests  33 passed (33)`
- `pnpm --filter @tonightly/api run typecheck`: `tsc --noEmit`, exit 0.
- `pnpm --filter @tonightly/api run lint`: `eslint .`, exit 0.
- I also ran my own probes of the Python and API rules on the same inputs (phones, pay wording, links, 50-80 kB inputs). These were throwaway scripts in the scratchpad and one temporary file in apps/api, deleted before commit. They are the evidence for findings 1, 7, 9 and 10.

## Each rule and "Look for" point
- Goal: Luma off, ticket sites off, never-read list, permission needed. The committed config and the adapters hold. Pages still get read through other paths: finding 2 (Luma), finding 5 (an enabled source with no permission, outside the CLI) and finding 8 (quicket.com).
- Goal: official ticket link only. Holds on both sides for tel:, sms:, mailto:, WhatsApp, Telegram, shorteners, link-in-bio, social, userinfo, percent-encoding and trailing-dot hosts. Gaps: dotted numbers in Python (finding 1) and full-width digits (finding 7).
- Goal: personal-pay-only goes to the curator with no payment route, number in no stored or published field. Python candidates and the API candidate and fields hold for spaced, dashed and +254 forms in English, Swahili and Sheng. Gaps: findings 1, 4, 7 and 11.
- Goal: one venue feed on while the rest stay unread. Holds (`cleared` with a note; exact URL match; tested).
- Goal: events-coverage. The 14-day window, the Nairobi time zone, cancelled, postponed and past events, "no area" and zero areas all hold. The data source is wrong: finding 3.
- Look for 1 (does what it says, nothing extra): findings 1-4. Nothing extra was added beyond the brief.
- Look for 2 (read a held site anyway): no other config path reads a no-parser site (check_source plus the fetcher). The API reader does not fetch links. The scheduler and recheck paths: findings 2, 5, 8 and 12. A half permission is refused (tested). A forged permission passes: finding 6.
- Look for 3 (leak a number): dots and brackets in Python (finding 1); full-width digits, words and one-digit groups (finding 7); wa.me, percent-encoded and userinfo links hold. Title, organiser, area, venue and performers are scrubbed in Python. Evidence holds: Python evidence is labels only, and API evidence text is scrubbed. The source link URL holds: posters and submissions use internal origins. The API's stored draft fails (finding 4). The candidate holds. On dedupe merges, `no_payment_route` is only a label. The payment route is the ticket_url, which is cleaned before any merge, so this holds. Python and API disagree: finding 1.
- Look for 4 (false positives): dates in normal forms, prices, Paybill, business Till, Buy Goods and "Paybill ... Account 07.." are not blanked or queued (holds). Dates in spaced groups are: finding 10.
- Look for 5 (regex on long input): the API route patterns are linear (under 2 ms at 80 kB). Python: finding 9, which was there before this change.
- Look for 6 (known limits): guessed hosts are finding 8. `no_payment_route` dropped on merge holds (see look for 3). The 14-day window is today plus 13 days in Nairobi time, which is acceptable. The draft text is finding 4. load_city without the CLI is finding 5. A source link URL with a number: none found.
- Look for 7 (fixture permissions): offline tests use .example hosts and still test what they did. The fixture Luma block can reach a live run through --config-dir: finding 6.
- Look for 8 (repo rules): no secrets, no hard-coded home paths, no main changes. Test numbers are placeholder patterns (0712 345 678, 0733 123 456).
- DECISIONS #46 and rule 1: source tag, provenance, kill switch and takedown are unchanged and hold. Handles: finding 11.

## Founder said

Nothing so far in this session.

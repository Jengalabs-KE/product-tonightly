# pp5 review, round 1: hand-over

Status: finished
Model: opus, effort: high

Reviewed `origin/oracle/pp5` at `478871f3` (base `main` at `e85520b`) against the pp5 build brief. Report: `.review/pp5-r1.md`.

Result: 11 findings: 0 blockers, 1 major, 7 minors, 3 lows. Verdict: fix needed.

- Major: the "held for later" total and the "ceiling" leave out the paid Android build (Expo, KES 2,451 a month), which the summary names. They also price deposits on the cheapest route (own Till) instead of the recommended aggregator. The busier-month ceiling is about KES 47,327 to 54,359, not 41,076 to 42,108.
- Minors: VAT is added to SMS only; Celcom is cheaper than "cheapest published" Mobitech on the one-off; the WhatsApp cross-check uses a service-message price as if it were a utility price; the summary calls real WhatsApp a launch blocker and does not state "lawyer first"; row 7 (ODPC "now") does not match the decision list or DECISIONS #21; the trademark search is outside the totals; no readable copy is noted in the note itself.
- Lows: wrong decision number (#3 for #40); "seven P5 items" and a "section 6" reference; lawyer-rate mark cell.

## Round-1 entry checks (decision 144 (6))

- The build brief's definition of done is pasted in the review brief. Each line can be checked by reading the note. Holds.
- The builder ran the checks its brief names and pasted the results (`.handover/pp5-build.md:9-13`). Holds.
- The self-check against the brief, with known limits, is there (`.handover/pp5-build.md:15-27`, `45-52`). Holds.

## Build "Done when", judged

- Every P5 item has a row; T46, T47 and T52 have their own (rows 8, 9, 7). Holds.
- Other paid items have a row or a "checked, free" line, and the hand-over lists what was searched. Holds, except the trademark search (finding 7).
- No empty cell. Holds.
- Every price has a dated source, or is marked assumed or quote only. Holds. One mark is overstated (finding 4) and one understated (finding 6).
- Totals follow from the rows. Every sum matches when recomputed; the scope is wrong for held and ceiling (finding 1) and for VAT (finding 2).
- Nothing bought, signed up for or sent. Holds: no sign of it in the files or commits.
- Hand-over finished and pushed. Holds.

## Totals recomputed

A throwaway Python script in the scratchpad, outside the repo. Results:
- One-off: 67,328 / 262,328 (P5), 17,736 (other), 85,064 / 280,064 (all).
- Monthly: 216 / 4,314 (P5), 4,128-5,160 (hosting), 4,344-5,376 and 8,442-9,474 (all).
- Held as written: 1,632 / 32,634.
- Ceiling as written: 5,976-7,008 / 41,076-42,108.
- Yearly after year one: 15,712, or 16,712 with the ODPC renewal spread.

Every figure matches as written. One rate, KES 129 = $1, is used throughout. What did not match the labels: held and ceiling (finding 1) and VAT (finding 2).

## Sources opened (8 Dec 2026, by page-reading helpers; the ODPC PDFs I read myself from the downloaded files)

- Meta WhatsApp pricing (S1): Kenya is in Rest of Africa; 1,000 free service messages a month per number from 1 Oct 2026; prices change quarterly. Matches. The per-message rates are not on the page (rate-card file only), as the note says.
- Kenyans.co.ke (S3): KES 0.52 is a service-message price, not a utility price (finding 4).
- Twilio Kenya voice (S5): US$0.3933 a minute and US$16 a number. Twilio Kenya SMS (S10): US$0.3134. Twilio Verify: US$0.05 plus channel. Match.
- Vapi (S6): US$0.05 a minute and US$5 credit. Match.
- Mobitech (S9): KES 0.35, VAT exclusive; sender IDs KES 7,800 and 8,000 under "Set Up Fees", with no renewal terms (finding 3).
- Celcom (S12): KES 0.60 a code and KES 6,500 one-time per network (finding 3).
- Truehost (S14): `.co.ke` KES 299 first year, KES 1,500 renewal. Porkbun table: Cloudflare `.com` US$11.17. Match.
- Cloudflare quick tunnels (S13): the hostname changes each time. Match.
- Expo (S17): 15 Android builds on the free plan; Starter US$19. Match.
- Groq (S19): `gpt-oss-120b` US$0.33 / US$0.71. Match.
- ODPC guidance note (S22) and Regulations 2021 (S23): KES 4,000 registration, KES 2,000 renewal "after every 2 years", two-year certificate, hospitality and direct marketing must register. Match. Controller and processor are two separate registrations (finding 6).
- IntaSend (S26): 3%, no setup fee, KES 100 payout. Match. Standard (S27): Till free to KES 500, then 0.55% capped at KES 200. Match.
- Supabase (S28), Oracle (S29), Google Play (S30), Apple (S31), Sentry (S36), Google Maps (S34): match. Apple says tax may be added (finding 2).
- Lawyer rates (S25): HTTP 403, not readable (finding 11).

## Rules checked

- The diff holds only `plan/22-p5-paid-items.md` and `.handover/pp5-build.md`. No `main` change.
- The build commits carry no AI credit. No secrets or real people's data.
- The note's "Fable review" and the hand-over's mention of the document tool use the same naming as `plan/19`. Not a finding.
- DECISIONS #23 (hosting) is the only item shown as approved, and it is approved.

## Tests run

- `git diff --name-only e85520b...origin/oracle/pp5`: the two expected files.
- `grep -n "KES" plan/22-p5-paid-items.md`: 44 lines. Each figure is marked or tied to a marked row.
- `grep -n -i "claude\|tonightly" plan/22-p5-paid-items.md`: no output.

Tests: pass. No install, build, test suite or GitHub Actions run.

Files written: `.review/pp5-r1.md` and `.handover/pp5-rev1.md` only. Nothing fixed, bought, signed up for or sent.

## Founder said

Nothing this session.

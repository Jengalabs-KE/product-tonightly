Status: finished
Model and effort I ran as: sonnet, high
What I did: Wrote `plan/22-p5-paid-items.md`: every P5 item (T46, T47 and T52 each with their own row) plus 6 more paid items found in plan/19, each with options, one-off and monthly cost at 100 and 2,000, a recommendation, what happens if not bought, and sources.
It has a summary with totals, the working, a "checked, free" list, a decision list for Nilay (safe default: do not buy), and a sources table with the date read.
I read about 20 provider pages myself and used three read-only research helpers for the rest. Their figures are marked [secondary]. Nothing was bought, signed up for, requested, sent or contacted.
Files changed: plan/22-p5-paid-items.md (new), .handover/pp5-build.md (new)
Wiring files touched: none

Tests run and result:
- `git diff --name-only origin/oracle/pp5...HEAD`: prints only `.handover/pp5-build.md` before the note commit; the note file `plan/22-p5-paid-items.md` is the only other changed file (pass; checked with `git diff --name-only e85520b HEAD` after the note commit).
- `grep -n "KES" plan/22-p5-paid-items.md`: every figure line carries a [confirmed], [secondary] or [assumed] mark (in the cell, the row's mark column, or the working). Pass.
- `grep -n -i "claude\|tonightly" plan/22-p5-paid-items.md`: no output (no Claude Doc link exists). Pass.
- Commit trailer check (`git log ... | awk 'NF<2'`): printed nothing. Pass.

Self-check against the brief:
- Every P5 item has a row: rows 1 WhatsApp (F14), 2 calls (F14), 3 SMS (T11), 4 test link (T17), 5 Android (checklist decision 5), 6 AI calls (N16), 7 ODPC (T52), 8 legal advice (T46), 9 deposits (T47). T46, T47, T52 each have their own row. Checked against the context-pack table.
- Other paid items in plan/19: I read the whole of plan/19 and searched it for: Google Places, map tiles, hosting and disk, app store accounts, error reporting, push, paid review or place data, social data vendor, Meta verification and D-U-N-S, free AI hosts, ticket feeds, domains. Rows 10 to 13 cover hosting, public-launch domains, store accounts and maps. A "checked, free" list covers the place data sources, Google Places allowance, push, error reporting, Meta verification, Instagram and TikTok routes, free AI hosts and the staging code. Items not priced because no source was read are named under "Not priced here" (Tilly web search, trademark, curator, ticket feeds, Plus by M-Pesa).
- No empty cell: every row has options, one-off, monthly at both volumes, blocker, recommendation, if-not-bought, sources and mark.
- Every price has a source number linking to section 7 with the date read, or is marked assumed or quote only (Africa's Talking number, Pesapal, DPO, Daraja go-live, Advanta, TextSMS, Onfon, lawyer, hired DPO).
- Totals follow from the rows. Working pasted below.
- Nothing was bought, signed up for or sent: confirmed. I created no accounts, filled no forms and requested no quotes. Pages that showed a bot check (ODPC FAQ page, Safaricom, Africa's Talking, Paystack, KENIC, Namecheap) were not worked round; I used the ODPC's own PDFs instead.

Totals working (KES 129 = $1, all whole shillings):
One-off recommended: 18,328 (sender IDs (7,800 + 8,000) x 1.16) + 4,000 (ODPC) + 45,000 to 240,000 (T46 lawyer, assumed) = 67,328 to 262,328 for the P5 items. Plus 1,740 (domains 1,441 + 299) + 15,996 (Google 3,225 + Apple 12,771) = 17,736. Total 85,064 to 280,064.
Monthly recommended: launch 155 (WhatsApp 300 x 0.516) + 61 (SMS 150 x 0.406) = 216; busier 3,096 + 1,218 = 4,314. Hosting 3,225 + 903 to 1,935 = 4,128 to 5,160. Total launch 4,344 to 5,376; busier 8,442 to 9,474.
Held items if all bought: launch 1,175 + 347 + 110 = 1,632; busier 23,494 + 6,940 + 2,200 = 32,634. Ceiling launch 5,976 to 7,008; busier 41,076 to 42,108.
Yearly after year one: Apple 12,771 + domains 2,941 = 15,712 (about 16,712 with ODPC renewal spread). I re-added every sum in Python; all matched.

Decisions for Nilay (safe default for each: do not buy):
1. WhatsApp booking messages: Cloud API direct, about KES 155 to 3,096 a month, after Meta verification and T46 advice. Recommend yes.
2. Booking phone calls: about KES 1,175 to 23,494 a month. Recommend not before launch.
3. SMS sign-in codes: Mobitech, KES 18,328 once, then KES 61 to 1,218 a month. Recommend yes before launch.
4. Fixed test link: free address, no domain. Recommend do not buy.
5. Android test build: free APK. Recommend do not buy.
6. AI calls beyond the free tiers: only if FA4 and a week on staging show free tiers fall short; cap KES 1,290 a month.
7. ODPC registration: KES 4,000 once (KES 8,000 if controller and processor); renewal KES 2,000 every 2 years. Recommend yes after the lawyer confirms the tier.
8. Legal advice on AI messages and calls (T46): KES 45,000 to 240,000 extra, assumed, quote only. Recommend yes, before items 1 and 2.
9. Deposits (T47): design only; build 6 to 10 agent-days if approved later.
10. Production hosting from 8 Feb: KES 4,128 to 5,160 a month (already approved, DECISIONS #23).
11. Public-launch domains: KES 1,740 first year.
12. Google Play and Apple accounts: KES 15,996 year one.
13. Maps: host our own tiles, do not buy.
Readable copy: no Claude Doc tool was available in this session (the Artifact quickstart said no first-party docs connector is attached). I did not make a private artifact page, since the brief's fallback is to say so. The note is `plan/22-p5-paid-items.md` on this branch.

Known limits:
- Meta's per-message rate (US$0.004, US$0.0225) comes from a rate-card file a helper read; the link is signed and expires. It matches Kenyans.co.ke's KES 0.52, so I marked it [secondary]. Open Meta's rate card in a browser before buying.
- Africa's Talking (voice and SMS), Safaricom Daraja and Till tariffs, Paystack, Pesapal and DPO prices sit behind bot checks or are not published; figures are secondary or quote only.
- The lawyer figure is a range built from an indicative hourly rate I did not open (search summary) times assumed hours. Ask for a fixed-fee quote.
- Volumes, call share, message counts, build days and sender-ID count are assumptions, marked so.
- The Oracle free allowance is now 2 OCPUs and 12 GB (Oracle's own page). I could not tell whether `jenga-cloud` fits inside it; it needs a look at the Oracle bill.
- Domain availability for "Plansy" and whether `jenga-cloud` has a fixed public IP were not checked.
- A July 2026 ODPC AI guidance note was named by a helper; its URL returned "not found", so it is unread. The lawyer should check it.

What is left or risky:
- Nilay decides each row. Nothing is bought.
- Wording check: the ODPC fee is KES 4,000 to register and KES 2,000 to renew (not KES 4,000 for renewal).
- `plan/08` still lists "Data vendor" and "Curated social collection" lines that DECISIONS #46 turned off; I left plan/08 alone (not in my file list).

## Founder said
nothing

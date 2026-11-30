# Plansy: three-year financial projection

Version 1, 29 Nov 2026. Marks: **[S]** sourced, **[A]** assumed, **[C]** calculated. KES 129 = $1 [A]. Tables are in KES thousands unless marked "KES M" (millions). MAU = monthly active users. Year 1 = calendar 2027.

Every number in the tables is [C]: computed from the [A] drivers below by one simple model (monthly for 36 months; in 2028 and 2029 users and venues grow smoothly from one year-end figure to the next). Nothing here is a forecast of fact. It shows what has to be true for each case.

---

## 1. Assumptions (all [A] unless marked)

### 1.1 Timing

| Item | Month |
| --- | --- |
| Build (prep in Dec 2026) | Jan–Feb 2027 |
| Hub pipeline live, verifiers start | Feb 2027 |
| Closed beta | Mar 2027 |
| Public launch, Nairobi (link-outs on, tracked from day one but most unpaid) | Apr 2027 (month 4) |
| Promoted placements; featured (paid) event organiser listings | V2, Dec 2027 (founder decision #20, 30 Nov 2026) |
| Hotel, staycation and experience affiliates; ride referrals; corporate outings | Jun 2027 (month 6) |
| Direct ticket and booking affiliate deals live (Kenyan ticket sites have no public programmes, so these need signed deals [S, always-fresh hub research section 4]) | Jul 2027 (month 7) |
| Venue Pro dashboard (V1); booking, deposit and deal fees start | Jul 2027 (month 7) |
| Venue Premium (V2, venue AI agent) | Dec 2027 |
| Plus and Plus Group tiers | 2028 |

**Phasing note (founder decision #20, 30 Nov 2026; was open decision OD-1).** Promoted placements, and featured organiser listings (which are promoted placement), start in V2 (Dec 2027), as the product docs (`docs/product/10`, `14`) say. **The model below has not been re-run yet:** its figures still start them in May 2027. Re-running it lowers 2027 revenue in the steady case by about KES 0.2M (promoted) plus the featured part of organiser listings; 2028 onward is almost unchanged.

**Cost note (founder decision #33, 30 Nov 2026).** Tilly and hub extraction now run on open-weight models (`plan/03`, sections 1 and 7; file 02). That lowers user cost from KES 18 to KES 11 a user a month in 2027 (15 to 9 in 2028, 13 to 8 in 2029) and AI extraction from KES 39,000 to KES 24,000 a month per city. **The tables below still use the old figures.** The full model re-run is still open, together with decision #20. Rough effect [C]: the steady case saves about KES 7 a user a month (about KES 210,000 a month at 30,000 users in Dec 2027) plus KES 15,000 a month per city; the fun-project case about KES 35,000 a month at 5,000 users plus KES 15,000. Both cases' cash low points get shallower and the first profitable months come earlier; the re-run will give the dates.

### 1.2 Fees per monthly user (KES a month)

From file 02. Later years rise because active users book more often [A].

| Stream | 2027 (full-year rate) | 2028 | 2029 | Basis |
| --- | ---: | ---: | ---: | --- |
| Ticket affiliate | 2.81 | 3.38 | 3.94 | 0.03 buyers × 2.5 tickets × KES 1,500 × 2.5%; × 1.0 / 1.2 / 1.4. Thin: 1–8% rates found abroad [S, hub research 4] |
| Booking affiliate | 2.00 | 2.40 | 2.80 | 0.05 link-out bookings × KES 40 |
| Hotel and staycation affiliate | 6.00 | 7.20 | 8.40 | 0.01 bookings × KES 15,000 × 4% |
| Experience affiliate (tours, spas, getaways) | 4.00 | 4.80 | 5.60 | 0.01 bookings × KES 5,000 × 8% |
| Ride referrals | 1.50 | 1.50 | 1.50 | no rate found |
| Other affiliate | 0.50 | 0.50 | 0.50 | |
| Promoted placements | 2.00 | 4.00 | 6.00 | |
| Booking fee | 6.00 | 7.20 | 8.40 | 0.15 × 80% × 50% × KES 100 |
| Deposit fee | 3.75 | 4.88 | 6.00 | 0.05 × KES 2,500 × 3%; × 1.0 / 1.3 / 1.6 |
| Deals | 1.00 | 1.00 | 1.00 | |
| Plus | 0 | 2.99 | 4.49 | 1% / 1.5% of users × KES 299 (Crew not modelled) |
| **Total** | **29.56** | **39.85** | **48.63** | |
| User cost (file 02 planning figure) | 18 | 15 | 13 | **Model still uses these.** On open models (decision #33, 30 Nov 2026) file 02 now gives **11 / 9 / 8**; not yet re-run |

### 1.3 Venues, organisers and corporate

| Item | 2027 | 2028 | 2029 |
| --- | --- | --- | --- |
| Average plan revenue per paying venue a month (file 06 tiers) | KES 2,000 (Pro at founding price) | KES 3,800 (Premium added) | KES 4,300 |
| Cost to serve a paying venue | KES 600 a month | same | same |
| Cost to sign a paying venue | KES 3,000 once | same | same |
| Corporate outing fee | 8% × KES 120,000 average bill = KES 9,600 each | same | same |
| Event organiser and expo paid listing | KES 7,000 average per paid listing (mix of KES 3,000 featured events and KES 15,000 expo packages) | same | same |

### 1.4 The three cases

| Driver | Fun project | Steady | Breakout |
| --- | --- | --- | --- |
| Who | Founder in spare time, AI tools, 1 verifier about 30 hours a week (human work needs about 45 hours a week at launch rising to about 60 by month 6, combining the hospitality and hub research estimates [S/A]; the founder covers the gap) | Small paid team in Nairobi, then 2 more Kenyan cities and 2 African cities | Funded team, fast growth to 10 cities |
| MAU Dec 2027 / 2028 / 2029 | 5,000 / 15,000 / 30,000 | 30,000 / 120,000 / 400,000 | 100,000 / 600,000 / 2,000,000 |
| Paying venues Dec 2027 / 2028 / 2029 | 14 / 70 / 140 | 140 / 600 / 1,800 | 380 / 2,000 / 7,000 |
| Corporate outings a month (Dec 2027 / 2028 / 2029) | 0 / 1 / 2 | 8 / 30 / 80 | 25 / 80 / 250 |
| Paid organiser listings a month (Dec 2027 / 2028 / 2029) | 5 / 8 / 15 | 20 / 60 / 200 | 50 / 200 / 600 |
| Cities with the hub running (2027 / 2028 / 2029) | 1 / 1 / 1 | 1 / 2 / 4 | 1 / 4 / 10 |
| Team a month, 2027 | KES 0 | KES 200,000 engineer from Jan; + 120,000 venue lead from Mar; + 150,000 community lead and night desk from Apr | KES 600,000 from Jan; 1.0M from Mar; 1.4M from Jun |
| Team a month, 2028 / 2029 | 0 / 0 | KES 1.5M (about 11 people incl. paid founder) / KES 4.5M (about 25) | KES 4.5M / KES 18.0M |
| Verification team a month (2027 / 2028 / 2029) | KES 45,000 from Mar / 45,000 / 60,000 | KES 120,000 (2 people, from Feb) / 280,000 (4) / 600,000 (8) | KES 240,000 / 900,000 / 2.4M |
| AI extraction | KES 39,000 a month per city (file 02), from Feb 2027. **On open models file 02 now gives KES 24,000; not yet re-run** | same | same |
| Data vendor | KES 9,700 once (Feb 2027) + KES 1,900 a month per city [S, vendor research] | same | same |
| Marketing a month (2027 / 2028 / 2029) | KES 20,000 from Mar / 40,000 / 60,000 | 75,000 in Mar, then 150,000 / 500,000 / 1.2M | 150,000 in Mar, then 800,000 / 2.5M / 10.0M |
| Tech fixed (hosting base, tools, stores) a month | KES 40,000 / 50,000 / 70,000 | 40,000 / 80,000 / 250,000 | 80,000 / 400,000 / 1.5M |
| Legal and compliance | KES 100,000 once (Feb 2027), then 5,000 a month | 300,000 once, then 20,000 / 100,000 / 200,000 a month | 500,000 once, then 50,000 / 300,000 / 800,000 |
| New-city launch costs a month (2028 / 2029) | 0 | KES 125,000 / 700,000 | KES 1.5M / 4.0M |
| Founder pay | none | none in 2027 | from 2028 |

Not included in any case: tax, company set-up beyond legal, office rent (co-working sits in "tech fixed"), repayment of founder money, currency moves, Plus Group plan and Teams plan income (file 06), own ticketing.

## 2. Fun-project case

One person can run this. The money needed is small. It does not grow beyond Nairobi on its own. Key results [C]: lowest cumulative cash KES -1.40M ($10,880); first profitable month Jan 2028.

### Year 1, month by month (KES thousands)

| Month | MAU | Paying venues | Venue plans | Use-linked and link-out fees | Corporate and organiser listings | **Revenue** | Variable cost | Fixed cost | **Net** | Cumulative |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Jan 27 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 45 | -45 | -45 |
| Feb 27 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 189 | -189 | -234 |
| Mar 27 | 100 | 0 | 0 | 0 | 0 | 0 | 2 | 151 | -153 | -386 |
| Apr 27 | 400 | 0 | 0 | 0 | 0 | 0 | 7 | 151 | -158 | -545 |
| May 27 | 800 | 0 | 0 | 2 | 7 | 9 | 14 | 151 | -157 | -701 |
| Jun 27 | 1,200 | 0 | 0 | 17 | 7 | 24 | 22 | 151 | -149 | -850 |
| Jul 27 | 1,600 | 0 | 0 | 47 | 14 | 61 | 29 | 151 | -118 | -968 |
| Aug 27 | 2,000 | 2 | 4 | 59 | 14 | 77 | 43 | 151 | -117 | -1,085 |
| Sep 27 | 2,500 | 4 | 8 | 74 | 21 | 103 | 53 | 151 | -101 | -1,187 |
| Oct 27 | 3,000 | 7 | 14 | 89 | 21 | 124 | 67 | 151 | -94 | -1,281 |
| Nov 27 | 4,000 | 10 | 20 | 118 | 28 | 166 | 87 | 151 | -72 | -1,353 |
| Dec 27 | 5,000 | 14 | 28 | 148 | 35 | 211 | 110 | 151 | -51 | -1,404 |
| **Year 1** | | | 74 | 553 | 147 | 774 | 435 | 1,743 | -1,404 | |

### Years 1 to 3

| Year | MAU at year end | Paying venues at year end | Venue plans (KES M) | Use-linked and link-out fees (KES M) | Corporate and organiser listings (KES M) | **Revenue (KES M)** | Revenue (USD) | Costs (KES M) | **Net (KES M)** | Net (USD) | Cash at year end (KES M) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 2027 | 5,000 | 14 | 0.1 | 0.6 | 0.1 | 0.8 | $6,004 | 2.2 | -1.4 | $-10,880 | -1.4 |
| 2028 | 15,000 | 70 | 1.7 | 4.6 | 0.8 | 7.0 | $54,547 | 4.3 | 2.7 | $21,047 | 1.3 |
| 2029 | 30,000 | 140 | 5.4 | 13.0 | 1.5 | 19.8 | $153,861 | 7.3 | 12.6 | $97,552 | 13.9 |

Revenue by stream (KES M):

| Year | Ticket affiliate | Booking affiliate | Hotel affiliate | Experience affiliate | Ride referrals | Other affiliate | Promoted | Booking fees | Deposit fees | Deals | Plus | Venue plans | Corporate and listings |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 2027 | 0.05 | 0.04 | 0.12 | 0.08 | 0.03 | 0.01 | 0.04 | 0.11 | 0.07 | 0.02 | 0.00 | 0.07 | 0.15 |
| 2028 | 0.39 | 0.27 | 0.82 | 0.55 | 0.17 | 0.06 | 0.46 | 0.82 | 0.56 | 0.11 | 0.34 | 1.70 | 0.79 |
| 2029 | 1.05 | 0.75 | 2.24 | 1.50 | 0.40 | 0.13 | 1.60 | 2.24 | 1.60 | 0.27 | 1.20 | 5.36 | 1.49 |

Costs by line (KES M):

| Year | Variable (users + venues + signing) | Team | Verification team | AI extraction | Marketing | Tech fixed + data | Legal and compliance | New cities |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 2027 | 0.43 | 0.00 | 0.45 | 0.43 | 0.20 | 0.51 | 0.15 | 0.00 |
| 2028 | 2.15 | 0.00 | 0.54 | 0.47 | 0.48 | 0.62 | 0.06 | 0.00 |
| 2029 | 4.43 | 0.00 | 0.72 | 0.47 | 0.72 | 0.86 | 0.06 | 0.00 |

## 3. Steady case

This is the plan of record if the month-10 gates are met (file 01, section 11). Key results [C]: lowest cumulative cash KES -8.48M ($65,732); first profitable month May 2028.

### Year 1, month by month (KES thousands)

| Month | MAU | Paying venues | Venue plans | Use-linked and link-out fees | Corporate and organiser listings | **Revenue** | Variable cost | Fixed cost | **Net** | Cumulative |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Jan 27 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 260 | -260 | -260 |
| Feb 27 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 709 | -709 | -969 |
| Mar 27 | 300 | 0 | 0 | 0 | 0 | 0 | 5 | 616 | -621 | -1,590 |
| Apr 27 | 1,500 | 0 | 0 | 0 | 0 | 0 | 27 | 841 | -868 | -2,458 |
| May 27 | 3,000 | 0 | 0 | 6 | 35 | 41 | 54 | 841 | -854 | -3,312 |
| Jun 27 | 5,000 | 0 | 0 | 70 | 75 | 145 | 90 | 841 | -786 | -4,098 |
| Jul 27 | 7,500 | 15 | 30 | 222 | 99 | 351 | 189 | 841 | -679 | -4,777 |
| Aug 27 | 10,000 | 35 | 70 | 296 | 122 | 488 | 261 | 841 | -614 | -5,391 |
| Sep 27 | 13,000 | 60 | 120 | 384 | 146 | 650 | 345 | 841 | -536 | -5,927 |
| Oct 27 | 17,000 | 85 | 170 | 503 | 170 | 842 | 432 | 841 | -431 | -6,357 |
| Nov 27 | 22,000 | 110 | 220 | 650 | 193 | 1,064 | 537 | 841 | -314 | -6,672 |
| Dec 27 | 30,000 | 140 | 280 | 887 | 217 | 1,384 | 714 | 841 | -171 | -6,843 |
| **Year 1** | | | 890 | 3,017 | 1,057 | 4,964 | 2,654 | 9,153 | -6,843 | |

### Years 1 to 3

| Year | MAU at year end | Paying venues at year end | Venue plans (KES M) | Use-linked and link-out fees (KES M) | Corporate and organiser listings (KES M) | **Revenue (KES M)** | Revenue (USD) | Costs (KES M) | **Net (KES M)** | Net (USD) | Cash at year end (KES M) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 2027 | 30,000 | 140 | 0.9 | 3.0 | 1.1 | 5.0 | $38,484 | 11.8 | -6.8 | $-53,046 | -6.8 |
| 2028 | 120,000 | 600 | 15.3 | 32.9 | 8.5 | 56.7 | $439,273 | 48.2 | 8.5 | $65,839 | 1.7 |
| 2029 | 400,000 | 1,800 | 59.0 | 142.6 | 26.0 | 227.6 | $1,764,435 | 141.3 | 86.3 | $668,891 | 87.9 |

Revenue by stream (KES M):

| Year | Ticket affiliate | Booking affiliate | Hotel affiliate | Experience affiliate | Ride referrals | Other affiliate | Promoted | Booking fees | Deposit fees | Deals | Plus | Venue plans | Corporate and listings |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 2027 | 0.28 | 0.20 | 0.63 | 0.42 | 0.16 | 0.05 | 0.21 | 0.60 | 0.37 | 0.10 | 0.00 | 0.89 | 1.06 |
| 2028 | 2.78 | 1.98 | 5.94 | 3.96 | 1.24 | 0.41 | 3.30 | 5.94 | 4.02 | 0.82 | 2.47 | 15.31 | 8.50 |
| 2029 | 11.55 | 8.21 | 24.64 | 16.43 | 4.40 | 1.47 | 17.60 | 24.64 | 17.60 | 2.93 | 13.15 | 58.98 | 26.02 |

Costs by line (KES M):

| Year | Variable (users + venues + signing) | Team | Verification team | AI extraction | Marketing | Tech fixed + data | Legal and compliance | New cities |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 2027 | 2.65 | 4.95 | 1.32 | 0.43 | 1.43 | 0.51 | 0.52 | 0.00 |
| 2028 | 16.17 | 18.00 | 3.36 | 0.94 | 6.00 | 1.01 | 1.20 | 1.50 |
| 2029 | 49.96 | 54.00 | 7.20 | 1.87 | 14.40 | 3.09 | 2.40 | 8.40 |

## 4. Breakout case

Needs outside money. Only worth starting if the steady-case gates are beaten clearly by month 10. Key results [C]: lowest cumulative cash KES -31.40M ($243,427); first profitable month Jun 2028.

### Year 1, month by month (KES thousands)

| Month | MAU | Paying venues | Venue plans | Use-linked and link-out fees | Corporate and organiser listings | **Revenue** | Variable cost | Fixed cost | **Net** | Cumulative |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Jan 27 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 730 | -730 | -730 |
| Feb 27 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1,469 | -1,469 | -2,199 |
| Mar 27 | 500 | 0 | 0 | 0 | 0 | 0 | 9 | 1,561 | -1,570 | -3,769 |
| Apr 27 | 5,000 | 0 | 0 | 0 | 45 | 45 | 90 | 2,211 | -2,256 | -6,025 |
| May 27 | 12,000 | 0 | 0 | 24 | 134 | 158 | 216 | 2,211 | -2,269 | -8,294 |
| Jun 27 | 20,000 | 0 | 0 | 280 | 198 | 478 | 360 | 2,611 | -2,493 | -10,787 |
| Jul 27 | 30,000 | 40 | 80 | 887 | 261 | 1,228 | 684 | 2,611 | -2,067 | -12,854 |
| Aug 27 | 42,000 | 90 | 180 | 1,242 | 325 | 1,747 | 960 | 2,611 | -1,824 | -14,678 |
| Sep 27 | 55,000 | 150 | 300 | 1,626 | 389 | 2,315 | 1,260 | 2,611 | -1,556 | -16,234 |
| Oct 27 | 68,000 | 220 | 440 | 2,010 | 453 | 2,903 | 1,566 | 2,611 | -1,274 | -17,508 |
| Nov 27 | 82,000 | 300 | 600 | 2,424 | 517 | 3,541 | 1,896 | 2,611 | -966 | -18,474 |
| Dec 27 | 100,000 | 380 | 760 | 2,956 | 590 | 4,306 | 2,268 | 2,611 | -573 | -19,047 |
| **Year 1** | | | 2,360 | 11,449 | 2,911 | 16,720 | 9,309 | 26,458 | -19,047 | |

### Years 1 to 3

| Year | MAU at year end | Paying venues at year end | Venue plans (KES M) | Use-linked and link-out fees (KES M) | Corporate and organiser listings (KES M) | **Revenue (KES M)** | Revenue (USD) | Costs (KES M) | **Net (KES M)** | Net (USD) | Cash at year end (KES M) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 2027 | 100,000 | 380 | 2.4 | 11.4 | 2.9 | 16.7 | $129,613 | 35.8 | -19.0 | $-147,651 | -19.0 |
| 2028 | 600,000 | 2,000 | 47.6 | 143.6 | 26.0 | 217.3 | $1,684,226 | 189.6 | 27.6 | $214,313 | 8.6 |
| 2029 | 2,000,000 | 7,000 | 216.9 | 713.1 | 79.2 | 1009.2 | $7,822,910 | 681.2 | 327.9 | $2,542,086 | 336.5 |

Revenue by stream (KES M):

| Year | Ticket affiliate | Booking affiliate | Hotel affiliate | Experience affiliate | Ride referrals | Other affiliate | Promoted | Booking fees | Deposit fees | Deals | Plus | Venue plans | Corporate and listings |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 2027 | 1.06 | 0.75 | 2.38 | 1.59 | 0.60 | 0.20 | 0.82 | 2.26 | 1.41 | 0.38 | 0.00 | 2.36 | 2.91 |
| 2028 | 12.17 | 8.65 | 25.96 | 17.30 | 5.41 | 1.80 | 14.42 | 25.96 | 17.57 | 3.60 | 10.78 | 47.63 | 26.02 |
| 2029 | 57.75 | 41.06 | 123.19 | 82.13 | 22.00 | 7.33 | 87.99 | 123.19 | 87.99 | 14.67 | 65.77 | 216.88 | 79.20 |

Costs by line (KES M):

| Year | Variable (users + venues + signing) | Team | Verification team | AI extraction | Marketing | Tech fixed + data | Legal and compliance | New cities |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 2027 | 9.31 | 14.00 | 2.64 | 0.43 | 7.35 | 0.99 | 1.05 | 0.00 |
| 2028 | 66.45 | 54.00 | 10.80 | 1.87 | 30.00 | 4.89 | 3.60 | 18.00 |
| 2029 | 235.91 | 216.00 | 28.80 | 4.68 | 120.00 | 18.23 | 9.60 | 48.00 |

## 5. Summary across cases

| | Fun project | Steady | Breakout |
| --- | --- | --- | --- |
| 2027 revenue | KES 0.8M ($6,000) | KES 5.0M ($38,500) | KES 16.7M ($130,000) |
| 2027 net | KES -1.4M (-$10,900) | KES -6.8M (-$53,000) | KES -19.0M (-$148,000) |
| 2029 revenue | KES 19.8M ($154,000) | KES 227.6M ($1.76M) | KES 1,009M ($7.8M) |
| 2029 net | KES +12.6M ($98,000) | KES +86.3M ($669,000) | KES +327.9M ($2.54M) |
| Lowest cumulative cash (money needed) | KES 1.4M ($10,900) | KES 8.5M ($66,000) | KES 31.4M ($243,000) |
| First profitable month | Jan 2028 | May 2028 | Jun 2028 |

How to read the money needed: it is the deepest point of cumulative cash, before any buffer. Add at least 50% for things going wrong (late venue sales, slower users, affiliate deals that never sign). So the fun project needs about KES 2.1M ($16,000) of the founder's money; the steady case about KES 13M ($100,000) from the founder, angels or a small pre-seed; the breakout case a raise of about $400,000–500,000.

The later years look rich because fixed costs (hub, team) are spread over many more users. Treat 2029 margins as an upper bound: real companies at this stage usually spend the surplus on growth.

## 6. What moves the result (steady case)

Each row changes one thing and keeps the rest [C]:

| Change | 2029 revenue | 2029 net | Lowest cash |
| --- | --- | --- | --- |
| Base | KES 227.6M | KES +86.3M | KES -8.5M |
| Fees per user half of plan (affiliates, booking, deposit, promotion, Plus) | KES 156.3M | KES +15.0M | KES -20.6M |
| Venue plan revenue half of plan | KES 198.1M | KES +56.8M | KES -11.0M |
| Both half | KES 126.8M | KES -14.5M | KES -41.2M |

Reading: the plan survives one bad driver but not two. Fees per user matter most, and the largest single fee lines are hotel and experience affiliates and the WhatsApp booking fee. The first things to measure in the beta: (1) do people click out and buy (tickets, hotels, experiences)? (2) do venues accept a KES 100 booking fee and pay KES 2,500 a month for Pro after the founding discount?

Biggest assumptions to test first:
1. Monthly users who make or join a plan, and bookings per user (0.15 a month).
2. Real affiliate rates: none signed; Kenyan ticket sites need direct deals; hotel and experience rates are [A]: Booking.com about 4% via CJ and GetYourGuide about 8% are reported but unverified (`knowledge/research/2026-11-29-venues-hospitality-business-discovery.md`).
3. Venue willingness to pay KES 2,500–7,500 a month.
4. Hub cost per city: can the verification team keep the tonight feed under 2% errors?
5. User cost per MAU near KES 11 on open models (was KES 18): AI live search, WhatsApp prices.

The model is simple enough to rebuild in a spreadsheet from sections 1.2–1.4.

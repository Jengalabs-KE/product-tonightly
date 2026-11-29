# 13. Metrics

Event names are defined in the tracking plan in `18`. Targets are first guesses for Nairobi; they are reset after the first 8 weeks of real data.

## North star

**Nights out confirmed through Tonightly per month.** A night out counts when a plan (group or solo) ends in a confirmed booking, a ticket click-out followed by "we went", a waitlist seat, or a "we went" check-in.

Why: it captures all the promises at once. The hub and the finder must surface something worth doing, the group must decide, the concierge must book, and people must actually go.

Target: 1,500 a month by month 3; 10,000 a month by month 12.

## The hub and the finder (the two promises)

| Metric | Definition | Target (month 3) |
| --- | --- | --- |
| Coverage | Share of a weekly hand-sampled "true list" of venues and events in central Nairobi that are in the app | 95% venues, 90% events |
| Freshness | Share of listings checked within their target window (events within 48 h of start, hours within 30 days) | 90% |
| Time to live | Median time from first public announcement to live in the app | Under 6 hours |
| Correction rate | Listings corrected or reported wrong per 100 | Under 3 |
| Auto-publish share | Share of items published without a human | 60–70% |
| Takedown time | Share of takedowns done within 24 hours | 100% |
| Finder answer rate | Requests with at least one result the user taps | 60% |
| Finder level mix | Share answered at level 1 / 2 / 3 | 70 / 25 / 5 |
| Finder cost | Cost per 1,000 requests | Under $25 |
| Live finds verified | Share of live finds later verified | 60% |
| Click-outs | Ticket or venue link taps per weekly active user | 1.5 |

## Activation

A new user is **activated** when, within 7 days, they do any two of: join or start a plan, save 3 places, follow 3 people or creators, tap Book or Get tickets, post a review.

| Metric | Target |
| --- | --- |
| Sign-up to activation (7 days) | 40% |
| Time to first plan or ticket tap | Median under 2 days |
| Onboarding completion | 80% |
| Web guest to app install (within 30 days of the plan) | 25% |

## Retention

| Metric | Target |
| --- | --- |
| Week 1 retention | 35% |
| Month 1 retention | 25% |
| Month 3 retention | 15% |
| Weekly active / monthly active | 35% |
| Crews with a plan in 2 of the last 4 weeks | 30% of active crews |
| Retention alerts opened (`18`) | 15% open rate; under 2% turn-off rate per type |
| Thursday weekend plan accepted | 10% of crews shown it |

## Group conversion

| Metric | Definition | Target |
| --- | --- | --- |
| Plan completion | Plans that lock with a decision | 70% |
| Time to decision | Median from plan created to lock | Under 3 hours |
| Invite open rate | Invite links opened / sent | 60% |
| Response rate | "In" members who answer availability | 80% |
| Vote participation | "In" members who vote on 3 or more places | 70% |
| Concierge pick win rate | Plans won by a concierge pick | 30–50% (too high means members stop suggesting) |
| Fairness | Plans where no "in" member voted No on the winner | 85% |
| Group satisfaction | Average post-visit group rating | 4.2 of 5 |
| Viral factor | New users per plan from invites | 1.5 |

## Booking

| Metric | Target |
| --- | --- |
| Booking request rate | Locked plans where the organiser taps Book: 60% |
| Booking confirmation rate | Requests confirmed by the venue: 75% |
| Venue reply time (WhatsApp) | Median under 15 minutes |
| Re-plan success | Declined bookings rebooked elsewhere within 30 min: 60% |
| False confirmations | Bookings shown as confirmed that were not: under 1% |
| No-show rate | Under 10% (under 5% with deposits) |
| Human escalations | Under 10% of bookings |

## Reviews

| Metric | Target |
| --- | --- |
| Review rate | Visits with a review within 3 days: 20% |
| Voice share | Reviews started by voice: 30% |
| Verified share | Reviews with a verification level V1–V3: 50% |
| Helpful reactions per review | 1.5 |
| Fake review removals | Tracked; investigated if over 2% |
| Moderation speed | Flags handled within target (`06`): 95% |

## Venue metrics

| Metric | Target (month 3) |
| --- | --- |
| Claimed venues | 100 |
| Opted in to WhatsApp booking requests | 60 |
| Listings fixed by venues in the last 30 days | 50% of claimed |
| Menus with allergen data | 40% of claimed |
| Bookings sent per active venue per month | 10 |
| Venue reply rate | 90% |
| Paid venues (V1, month 6) | 50 |
| Venue churn (paid) | Under 5% a month |

## Unit economics to watch

User cost per monthly active user (planning figure KES 18, about US$0.14, all in; cut features if it stays above KES 25 for two months, `docs/business/02`), WhatsApp cost per plan, Google and vendor data cost per month, human verification hours per 1,000 listings, revenue per paid venue, affiliate revenue per 1,000 click-outs.

## Guardrail metrics (must not get worse)

Crash-free sessions 99.5%; app size under 40 MB; first screen under 3 s on a mid-range Android on 3G; push turn-off rate; privacy complaints; takedown misses; payment failures.

## How we test

- Every ranking weight, scoring weight and alert type changes behind an A/B test on the metrics above.
- Weekly dashboard for the team; monthly review with the founder.

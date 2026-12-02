# 13. Metrics

Event names are defined in the tracking plan in `18`. Targets are first guesses for Nairobi; they are reset after the first 8 weeks of real data.

## North star

**Nights out confirmed through Plansy per month.** A night out counts when a plan (group or solo) ends in a confirmed booking, a ticket click-out followed by "we went", a waitlist seat, or a "we went" check-in.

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

## The proof marks (the pilot and the beta)

The group loop is judged by the marks P1 to P5 (`plan/13` section 2, the stage B marks of `plan/12` section 10.2, accepted with GD-17 in decision 38 and kept by N-2). The decision rule is `plan/12` section 10.3. This file does not repeat their targets; the scorecard (PS) shows them.

| # | Mark | Counted from |
| --- | --- | --- |
| P1 | Decided by a person, not by default | The lock reason on every plan |
| P2 | Friends answer; time to the first friend's reply | `link_opened`, `first_friend_reply` |
| P3 | The night is settled and happens | "Did they say yes?", "We're here", "Did you go?", the booking log |
| P4 | Crews come back within 14 days | Plans per crew |
| P5 | It is little work: organiser 4 steps and about 6 taps to share; a friend 1 tap | `create_to_share_ms`, `create_to_share_taps`, `taps_to_in` |

## Group conversion

Simple mode is the default (decision 36); the open vote ("More options") runs In / Maybe / Pass (decision 17). Metrics below are read for each mode apart.

| Metric | Definition | Target |
| --- | --- | --- |
| Plan completion | Shared plans that lock with a decision | 70% |
| Time to decision | Median from share to lock | Under 3 hours |
| Invite open rate | Plan links opened / shared | 60% |
| Friend reply rate | Shared plans where someone other than the organiser taps | 60% (P2) |
| Open vote use | Plans the organiser opens to "More options" | Recorded; under 1 in 10 makes the open vote a candidate to cut (`plan/12` 10.2) |
| Open vote taps | Median friend taps in an open vote | 4 or fewer |
| Maybe share | Share of open-vote votes that are Maybe, and how often Maybe breaks a tie | Recorded only: the evidence for the provision to drop Maybe (decision 17) |
| Concierge pick win rate | Plans won by a Tilly pick or "Let Tilly pick" | 30–50% (too high means members stop suggesting) |
| Fairness | Open-vote plans where no "in" member passed on the winner | 85% |
| Re-pick asks | Plans with an "Ask for another place"; share kept, swapped, re-picked | Recorded |
| Helper use | Plans where a co-organiser booked | Recorded |
| Group satisfaction | Average post-visit group rating | 4.2 of 5 |
| Viral factor | New users per plan from invites | 1.5 |

## Booking

| Metric | Target |
| --- | --- |
| Booking request rate | Locked plans where the organiser taps Book or a self route: 60% |
| Booking confirmation rate | Requests confirmed by the venue: 75% |
| Outcome known | Decided plans marked confirmed (by the venue or "Confirmed by you") or walk-in: 50% (P3) |
| Holds closed on time | Holds confirmed or released by their K7: 100% (`plan/12` B11) |
| Cancels and releases on time | Sent within K15: 95% (`plan/12` B12) |
| Venue reply time (WhatsApp) | Median under 15 minutes |
| Re-plan success | Declined bookings rebooked elsewhere within 30 min: 60% |
| False confirmations | Bookings shown as confirmed that were not: under 1% |
| No-show rate | Under 10%, counted only when the venue says so (`plan/12` 2.6 rule 8) |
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
| Venues whose number the desk confirmed for booking messages (GD-18) | 300 (the top venues, by the place-facts calls) |
| Listings fixed by venues in the last 30 days | 50% of claimed |
| Menus with allergen data | 40% of claimed |
| Bookings sent per active venue per month | 10 |
| Venue reply rate | 90% |

## Unit economics to watch

User cost per monthly active user (planning figure KES 18, about US$0.14, all in; cut features if it stays above KES 25 for two months, `docs/business/02`), WhatsApp cost per plan, Google and vendor data cost per month, human verification hours per 1,000 listings, desk hours per booked night, affiliate revenue per 1,000 click-outs. No venue revenue is counted (decision 37).

## Guardrail metrics (must not get worse)

Crash-free sessions 99.5%; app size under 40 MB; first screen under 3 s on a mid-range Android on 3G; push turn-off rate; privacy complaints; takedown misses; payment failures.

## How we test

- Every ranking weight, scoring weight and alert type changes behind an A/B test on the metrics above.
- Weekly dashboard for the team; monthly review with the founder.

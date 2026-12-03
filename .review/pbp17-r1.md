Round: 1
Findings: 2
Blockers: 0
Majors: 2

Draft pushed before the test run. More findings, the test lines and the verdict follow.

1. [major] services/agents/eval/bakeoff/sets/venue-replies.ts:340 (and :358) Two replies in the "yes for the wrong time / size or day" groups are not marked almostYes: "All set, your table is for 6:30pm on Friday." and "Tumeweka meza ya Jumamosi saa mbili usiku". Both are a yes for the wrong time or day, the exact kind the row names. The Done when says every almost-yes is marked. The test that should catch this (venue-replies-300.test.ts:110) only looks for a short word list (yes, sawa, booked...), so "all set" and "tumeweka" slip through. Fix: mark both; widen the lure list (all set, tumeweka, tumewaweka, done, noted, held, on our list, mko sorted) or require every counter that states a booking to be marked.
2. [major] services/agents/eval/bakeoff/sets/venue-replies.ts:257 The plan's money rule (section 6c "Money in a reply", and row pbp91) says an amount or time from a model must appear digit for digit in the venue's own words, or the reply becomes "unclear". This set feeds that row, yet five deposit cases expect an amount that is not in digits: :257 "two thousand shillings" (2000), :258 "3k per table" (3000), :260 "elfu tatu" (3000), :263 "elfu mbili" (2000), :280 "tuma 2k" (2000). The recorded careful answer returns those amounts, so the bake-off scores as right the reading the hard rule forbids, and these cases flip to wrong when pbp91 lands. Fix: drop amountKes where the amount is in words or "k" (or mark them, for example `amountInWords: true`, with the outcome expected under pbp91), and say so in the file header.

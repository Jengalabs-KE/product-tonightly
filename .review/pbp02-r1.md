# Review: doc 21, trending and good-for (pbp02, round 1)

Reviewer: a fresh session that did not write doc 21. Report only; nothing in doc 21 was changed.
Reviewed: `docs/product/21-trending-and-good-for.md` on `oracle/pbp02` at `c4ac369`.
Read against: doc 20 on `oracle/pex02` at `6621173`; `plan/PLANSY-BUILD-PLAN-2026-12-03.md` (sections 3c, 4a to 4d, 5d, 8, rows `pbp02` and `pbp13`); doc 08; doc 19; doc 07; `docs/legal/01-privacy-notice.md`; the migrations on `origin/main` and `origin/oracle/pltrend`; `services/agents/src/booking/reply.ts`.
Line numbers are doc 21's unless another file is named.

```
Round: 1
Findings: 20
Blockers: 0
Majors: 5
Tests: pass (documents only)
Verdict: fix needed
```

## Findings

1. [major] `21:303`, `21:299`, `21:409`, `21:446`, `21:450` **A Plan hand-off shows members' private limits and budget to the organiser and the crew.** For `{ planId, itemId }`, `hardLimits` lists the kinds taken from members' private profiles (faith, diet, allergy, age). The organiser can read it through `GET /handoffs/:handoffId` and the data export. The reasons are frozen into the booking and shown word for word on the Booked pass and "It's on" to the whole crew. One of those reasons is `price.under_budget` ("Under your KES {amount} a head"). On a Plan, the amount is the lowest member's private budget cap (`supabase/migrations/20261201120100_b25_02_search.sql:217`, `min(budget_cap_minor)`). In a Plan of 2 or 3 this reveals one member's faith or diet, which is sensitive data under the Kenya Data Protection Act, or their private budget. That breaks doc 20 part 3 ("without saying whose limits they are", no `leftOut` on a Plan) and the privacy notice (`docs/legal/01-privacy-notice.md:34-35`, `:111`: "your budget ... and allergies are not shown"). **Fix:** for a Plan hand-off, keep `hardLimits` on the server only: not in `GET /handoffs`, not in the export. The booking agent re-reads members' limits when it re-checks. Never build `price.under_budget` from private Plan answers (drop it, or use a neutral sentence with no amount). Add a test for each.

2. [major] `21:283`, `21:74`, `21:22` **Outside buzz changes the order of Explore and Tilly answers, which decision 21 forbids.** Part 7 step 3 adds a `trend` lift to doc 20's Explore sum when `prefer.trending` is set. Every occasion Ask sets it (A1, plan 4d). The trending score includes signal 5, outside buzz, at `buzz_weight` 1. So outside buzz moves Explore and Tilly results. Decision 21 allows buzz to change "the Trending lists only", and doc 20 part 2 says "Buzz is shown, not ranked; `ranking.buzz.feed_weight` stays 0". Setting `buzz_weight` to 0 is no answer: that also takes buzz off the Trending lists. "Capped below the gap between two good-for levels" has no number either, because levels are not scores. **Fix:** base the Explore `trend` part on a score without signal 5 (or on rank in a list built without it), and say so in part 7. Put the cap in `ranking.explore.weights` as a number. Add a `pbp49` test: changing `buzz_observations` rows does not change the order from `ranking.explore()`.

3. [major] `21:228`, `21:246-249` **A claimed venue's own facts can push its own chip over the bar.** Family 5 ("The venue says") is weight 0.5 in the `for` sum. Example: 7 Take picks and 2 crews give 8.6 ÷ 11.6 = 0.74, so the tag is Likely. Add the venue's 0.5 and it becomes 9.1 ÷ 12.1 = 0.75, so Strong: a chip, a filter match, and Tilly says "good for". Likewise 4 picks alone (0.57, Hidden) plus the venue gives 4.5 ÷ 7.5 = 0.60, so "People also say" appears. Plan 4b says family 5 is "never a chip", and plan section 8 ("Also confirm") says no "claim" ever touches a good-for chip. **Fix:** family 5 is shown only. Weight 0 in confidence, and it does not count as a voice.

4. [major] `21:207`, `21:510` **Free entry makes an event or thing to do "Good for cheap eats" as a Fact.** The Events cell says "Free, or a price from at or under the line: Fact", and the Things-to-do cell says "Highest price a head at or under the line: Fact". So a free jazz concert, a free museum day or a forest walk gets a Fact chip and matches the Cheap eats filter, though nothing there is food. G3 shows this for the garden market, where entry is free but food prices are unknown. The places rule, by contrast, is limited to food and drink places. **Fix:** for events and things to do, Cheap eats is a Fact only when the category is food or drink (a food market or food festival) and a sourced food price a head is at or under the line. Free entry stays doc 20's `price.free`.

5. [major] `21:311`, `21:445-447`, `21:558` **`POST /handoffs` says nothing about ownership, and A4 cannot be built on it.** The route takes `{ runId, itemId }` or `{ planId, itemId }` but never says the run must be the caller's or that the caller must organise the Plan. Without that, another person's stored parsed request, with its hard-limit kinds, could be copied into a caller's hand-off. A4 cannot be built as written. Its run was made signed out, so it has no owner to check. And the party size asked after sign-in ("groupSize: 4") has no field in the route; "re-run with the stored parsed request" would drop it. **Fix:** a run must belong to the caller, or to the caller's signed-out session, claimed once at sign-in. A Plan needs its organiser. Add `partySize` (and `slot`) to the body as the only fields a client sets, checked against the request.

6. [minor] `21:38`, `21:42`, `21:44-48` **Part 1 adds window fit rules that doc 20 does not have.** It says it "adds no new meaning of any window", but its table sets its own rules. A place on Tonight must be open 60 minutes in the window; doc 20 uses 60 minutes only for day parts. A place on This weekend must be "open on at least one of its days". Things to do go "as places", while doc 20 gives them curated day parts. Line 42 then says doc 20's time fit decides. **Fix:** replace the per-kind cells with "doc 20's time fit for that window", or move these rules into doc 20 part 2.

7. [minor] `21:136`, `21:165-170` **Doc 20 does not point to the new codes and groups.** Doc 20 part 4 says "Every code has a place" in its orders and "A new reason needs a code, a sentence here". Doc 21 adds the Trend group, puts `goodfor.tag` into the Fit group and defines 12 codes, but doc 20 has no pointer to them. A `pex34` build of `why.ts` from doc 20 will not have them. **Fix:** add one line to doc 20 part 4 that doc 21 part 4 adds the Trend and Good-for codes and their places in the orders.

8. [minor] `21:298`, `21:530-533` **A1's hand-off is not in card order.** `reasons` is "in card order", and part 4 puts the Time group first, with the matching `goodfor.tag` right after it. A1 lists `goodfor.tag` before `time.open_till`. **Fix:** reorder A1 (Time, good-for, `trend.on_list`, `trend.booked_out`), or say the pill's reason goes first.

9. [minor] `21:113`, `21:117`, `21:130`, `21:169` **"Booked out" counts replies about one party size and shows in any window.** The reader marks "no space" and "no tables" as `full` (`reply.ts:53`) even when the reply is about one party size ("no space for 14"). So two big-group requests on one Saturday make a small place show "Booked out last Saturday" to a couple. The size band is stored (line 130) but never used. The Trend group also shows the line on any Explore card, for example a Tuesday lunch search, though part 3 says "on a night like the one you want". **Fix:** count only `full` replies for parties under `goodfor.big_group_size`, or by band. Show the line only on night-half cards.

10. [minor] `21:115`, `21:494` **The ticket-page cause of "booked out" is not limited to cleared sources (rule 1).** It reads a sold-out session "by our polite reader". Plan decision 1 keeps every ticket reader off: Mookh's terms bar copying, Quicket's robots.txt blocks bots, and Ticketsasa waits for Nilay. Family 8 says "only cleared sites", but this cause does not. T4 relies on "the seller's page" without naming the seller. **Fix:** "only from a seller cleared in plan section 2, or a partner feed". Name the kind of seller in T4.

11. [minor] `21:344`, `21:71`, `21:336` **The visibility rule is applied unevenly.** Part 9 counts only Takes visible to everyone for good-for, because a count "would tell people something the author chose not to show". The built Trending `take` signal counts every live Take with no audience check (`oracle/pltrend`, `20261206160100_pltrend_03_inputs_people_rsvp.sql`, CTE `own`). Family 3, `trend.going` and signal 3 also ignore `user_profiles.privacy.plans`. **Fix:** `pbp33` already changes `trending_inputs()`; apply the same Take visibility rule there. Say whether `privacy.plans = only_me` keeps a person's plans out of family 3, signal 3 and `trend.going`, or leave it to the advocate in open point 1.

12. [minor] `21:414-424` **The purge does not reach the frozen copies of reasons.** `bookings.reasons` (`pbp69`) and `handoffs.reasons` keep each reason's facts, source names and links after a source is purged. Only "a removed item" ends a hand-off. Doc 08 line 50 says a takedown is done within 24 hours. **Fix:** add two rows. A source purge removes that source's facts and links from `handoffs.reasons` and `bookings.reasons`, keeping the sentence and marking "source removed". `pex39`'s test then covers both.

13. [minor] `21:206`, `21:509-510`, `21:556` **Families overlaps doc 20's kids rules.** In doc 20 (part 2, part 3 `filters.kids`, part 4 `kids.ok`), an event's `kids` value falls back to its place. Doc 21 makes event `kids = yes` a Fact for Families, so a value copied from the venue becomes a Fact, though doc 21 says venue evidence counts only at half weight. One card can say both "Good with kids" and "Good for families", the same fact twice. A4 maps "for the family" to `goodFor: [families]`, not `filters.kids`. **Fix:** make Families a Fact only from the event's own source value. Do not build `kids.ok` when the Families chip or reason shows. Say which of the two Tilly uses for "family".

14. [minor] `21:521`, `21:545`, `21:551`, `21:556` **No rule says when a good-for tag is a filter and when it is a preference.** "Birthday" becomes a preference (A1), but "date night" (A2), "work drinks" (A3) and "family" (A4) become filters. In a beta with few Takes, a filter often empties the list. Plan 4d reads "birthday for 8" as "good for birthdays and big groups". **Fix:** one rule in part 7 (for example: a tag implied by group size or a stated need is a filter; an occasion is a preference) and make A1 to A4 follow it.

15. [minor] `21:203` **A thing-to-do rule sits in the places column.** For big groups, the places "Hard fact" cell says "A thing to do whose largest group is 8 or more". Places get no hard fact for big groups, though part 4 lists the line "Takes groups of up to {n}". **Fix:** name the stored place field (or "none"), and keep the thing-to-do rule in its own column.

16. [minor] `21:202-211`, `21:274`, `21:511` **"The venue's level at half weight" is not defined.** A level is not a weight. G3 suggests the venue's for and against sums are halved and the confidence worked out again. **Fix:** state the rule in part 7: the venue's sums × 0.5, as one more family, worked out again with the event's own evidence.

17. [minor] `21:57-60` **The Today shelf switches to "This weekend" at a fixed time, Thursday 12:00.** Doc 20 makes the weekend a city setting (`pex25`: a Friday-and-Saturday weekend, or a holiday that starts it on Thursday 17:00). **Fix:** "from 12:00 on the day before the city's weekend window starts".

18. [low] `21:32` **Wrong source for budget as a hard limit.** The rule row says doc 07 lists "allergies, diet, faith, age, budget". Doc 07 line 11 lists allergies, diet, faith and age; the budget cap is doc 20 part 2's. **Fix:** cite doc 20 for budget.

19. [low] `21:160` **`goodfor.may_suit` wording can be misread.** "Never a card reason, a pill or a filter match unless 'Include likely' is on" can be read as letting it become a card reason when the switch is on. **Fix:** "Never a card reason or a pill. A filter match only with 'Include likely'."

20. [low] `21:190` **`gfe.against` names a family that has no "against".** It covers "1 and 2, against", but a Take pick (family 1) cannot be against. **Fix:** "family 2, against".

## Step 2, point by point

| Check | Answer |
| --- | --- |
| Doc 20: the same windows | Uses `ranking.window()` and doc 20's three windows. The 7-day base list is admin only. Defined twice in part: the per-kind fit rules (finding 6). The shelf weekday is fixed (finding 17) |
| Doc 20: the same reason codes | Uses doc 20's scheme and reuses `friends.*`, `buzz.label` and `new.this_week`. Example orders mostly hold (T1 to T4 checked). Problems: findings 7, 8 and 13 |
| Doc 20: the same consent map | Personal signals point to doc 20 part 6. New counts are non-personal, with floors. Gaps: the Plan hand-off leak (finding 1) and the uneven visibility rule (finding 11) |
| None defined twice | True except finding 6 (window fit) and finding 13 (kids and Families) |
| Rule 1 (doc 08) | No Google text: yes (part 6 "Never", the `goodfor_evidence_write()` refusal). Social only through the official API: yes. Facts and links: yes. Credit: evidence lines carry links. Takedown: purge table, except the frozen copies (finding 12). Source of ticket pages: finding 10 |
| Privacy pack | Open point 1 rightly sends "plans, bookings and venue replies as public counts" to the advocate; the quote it relies on is at `docs/legal/01-privacy-notice.md:143`. Leaks of private limits and budget: finding 1. The bookings row in the notice (line 44) names only "request a table" as the purpose of a venue reply, so "booked out" needs the same advocate line as open point 1 |
| Doc 19 | `trend.saved` is not built beside "Saved on Plansy": yes. `countText()` rounding matches doc 19 line 85 (23 shows "20+", 47 shows "40+"). Warnings win, as `buzzAllowedWith()`: yes. Buzz reaching Explore order: finding 2 |
| Hard limits | Part 7: limits remove items first, and good-for never brings one back. Families never overrides the age limit. Hand-off kinds: finding 1. Citation: finding 18 |
| Section 5d | No countdowns: "booked out" is a dated past fact. Numbers only from stored rows, rounded down. Nothing paid touches Trending (part 2). Venue claims touching a chip: finding 3. "Book ahead" in any window: finding 9 |
| Facts checked against the repo | All 6 reused tag slugs exist in `20261130100900_b08_10_reference_seed.sql`, and the 4 new ones do not. `plans.occasion` has `date`, `birthday` and `team_outing`. `reply.ts:53` reads the five `full` phrases as stated. The newest migration on `origin/main` is `20261205130000_plfeeds_event_collections.sql`. `oracle/pltrend` uses `20261204130000`, `20261206160000` and `20261206160100`. Doc 21's twelve files (8 Dec, 12:00 to 13:50) clash with none of these or with doc 20's eleven. Open point 5 (the `pltrend` and `g2_01` clash) is correct. The confidence arithmetic in part 7 and G1, G2 and G4 is right |

## Row `pbp02` "Done when"

| Line | Met? |
| --- | --- |
| The doc has those parts | Yes. The row says "9 parts" but lists 10; the doc has all 10 (parts 1 to 10) |
| 12 worked examples (4 trending reasons, 4 chips with evidence, 4 Asks with a hand-off) | Yes: T1 to T4, G1 to G4, A1 to A4. A4 cannot be built on the route as written (finding 5) |
| Nothing doc 20 owns is defined twice | Nearly. Findings 6 and 13 |
| Each migration listed with a timestamp that clashes with none on main | Yes. Checked against `origin/main`, doc 20 and `oracle/pltrend` |

Row `pbp13` "Done when" ("no blocker or major left open"): **not met**. 5 majors are open, so round 2 is needed after the fixes.

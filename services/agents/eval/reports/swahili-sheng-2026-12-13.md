# Tilly on Swahili, Sheng and mixed asks (T48), 13 Dec 2026

## In plain words

Of the 15 Swahili, Sheng and mixed asks, Tilly gave good picks for 12 and missed 3: a **20% failure rate on picks**. The 35 English asks missed 2: **5.7%**. Looking at what Tilly understood, field by field, it got only 10 of the 15 fully right: a **33.3% failure rate on reading**. Several asks still got good picks because the place and the kind of food were understood and only the time or the cheapness was lost.

The small sets move the rate a lot (one ask is 6.7 points). Treat it as a pointer to what to fix, not a final rate.

## What was measured

- **Path: rules only, no model.** Each ask goes through Tilly's word rules (`services/agents/src/finder/rules.ts`), then the one suggestion engine, on a made-up catalogue. No live model, no key, no network, no database. A model reading the same words may do better or worse. This report does not say.
- Picks are judged against a written rule for each ask (the rubric in `eval/picks/asks.ts`): the first pick is good, at least two of the top three are good, no "never" pick, the advisory shown where asked.
- Reading is judged against what a Swahili speaker would say the ask means, written before the first run (`eval/tilly/swahili.ts`, `READINGS`). No expectation was loosened to pass.
- Hand scoring is not done. The people and places are made up.

Run it again (no key, offline): `pnpm --filter @tonightly/agents eval:swahili`. The same asks run in `pnpm --filter @tonightly/agents eval:tilly`. To measure a live model on the server, use `pnpm --filter @tonightly/agents eval:live` (it needs a key; not run here).

## Rates by kind

| Kind | Asks | Good picks | Pick failure rate | Read right | Reading failure rate |
| --- | --- | --- | --- | --- | --- |
| English | 35 | 33 | 5.7% | not measured | not measured |
| Swahili | 5 | 5 | 0% | 5 | 0% |
| Sheng | 3 | 2 | 33.3% | 1 | 66.7% |
| Mixed (Swahili and English) | 7 | 5 | 28.6% | 4 | 42.9% |
| **Swahili, Sheng and mixed together** | **15** | **12** | **20%** | **10** | **33.3%** |

## Every failed ask

Picks (3 of 15):

- **S07** (Sheng) "niko na budget ya 1000, wapi naeza kula Kili": the first pick costs about KSh 1,400. The budget was not read.
- **S10** (mixed) "sio rooftop, nataka bar ya kawaida Westlands": the only pick is a rooftop. "Not a rooftop" was read as "a rooftop".
- **S13** (mixed) "kahawa na wifi Westlands mchana": the first pick is a coworking desk, not a coffee place.

Reading (5 of 15; what was expected, what Tilly understood):

| Ask | Field | Expected | Understood |
| --- | --- | --- | --- |
| S03 "chakula cha bei poa tao" | cheap food | cheap eats | nothing ("bei poa" not read) |
| S07 "niko na budget ya 1000, wapi naeza kula Kili" | budget | 1000 | nothing ("budget ya 1000" not read) |
| S08 "rooftop ya kunywa jioni hii Upperhill" | date and time | today, evening | nothing (a part of the day with no day word gives no time) |
| S10 "sio rooftop, nataka bar ya kawaida Westlands" | not this | no rooftop | rooftop |
| S13 "kahawa na wifi Westlands mchana" | time | afternoon | nothing (same cause) |

The missing-key ask (S12 "tupange kitu poa kesho") passed: Tilly asks a question and shows no picks.

## Commonest causes, and what to fix first

1. **A part of the day with no day word gives no time (2 asks: S08 "jioni hii", S13 "mchana").** Tilly knows the words (usiku, jioni, mchana, asubuhi) but `whenFromText` (`rules.ts`) returns nothing unless a day word comes with them. Fix there: a part of the day alone means today. Cheapest fix.
2. **Money phrases (2 asks).** "budget ya 1000" and "bei poa" are not read. Add "budget ya N" to the budget rules and "bei poa", "bei nafuu" to cheap eats.
3. **"Not this" is not understood (1 ask).** "sio X", "bila X", "si X" must remove X, not add it. Tilly needs one rule for negation in English and Swahili ("not a rooftop" too).
4. **Coffee and wifi (1 ask, also English A15).** A coworking desk beats a coffee place. Fix in ranking, once the read sets "coffee".

Where to fix: `services/agents/src/finder/rules.ts` (1 to 3) and the engine weights in `packages/ranking` (4). This change fixes no product code.

## Asks I changed (for a Swahili speaker to check)

The set stays at exactly 50. Two Swahili, Sheng and mixed asks were replaced because the 15 had no "not this" refinement and no ask with something key missing.

| Ask | Before | After |
| --- | --- | --- |
| S10 | "mziki wa live leo usiku" (live music tonight), Swahili | "sio rooftop, nataka bar ya kawaida Westlands" (not a rooftop, I want an ordinary bar in Westlands), marked mixed |
| S12 | "sherehe ya amapiano Thika Road weekendi" (an amapiano party on Thika Road at the weekend), mixed | "tupange kitu poa kesho" (let's plan something nice tomorrow), Swahili; the right answer is one question and no picks |

Note on a fix: S01 and S02 first expected a part of the day as well as "tonight". A review showed that "leo usiku" and "usiku huu" already mean tonight and are read, so that second expectation was wrong, not a Tilly miss. It was removed from those two before this report; no other expectation changed after the first run.

Please check both for natural wording, and that the language kind on each is right. Live music and a party on Thika Road are still covered by other asks (S02, S11 and the English asks).

The ask S03 "chakula cha bei poa tao" and the other 12 are unchanged. Their kinds (Swahili, Sheng, mixed) are as in the set.

## What the 15 cover

People (S02 four of us; S14 a date is two), date (S06, S11, S12), time (S01, S02, S08, S13), area (most), budget (S03, S07), vibe (S08 rooftop, S14 date night), food needs (S09 no meat), a "not this" refinement (S10), and something key missing (S12). A test checks this coverage (`eval/tilly/swahili.test.ts`).

## Not covered

Voice is out of scope. A live model is not measured. No Swahili speaker has hand scored the answers yet.

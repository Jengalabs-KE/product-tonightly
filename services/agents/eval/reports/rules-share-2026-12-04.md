# Rules share: how much of an Ask the rules read right (2026-12-04)

Plan row pbp09. Every Ask in the eval sets on main was read by the rules alone: the finder with the model switched off, no web search, no page read. The answer was compared with the parse a good model should give. Nothing was called outside the process.

Made by `services/agents/eval/suites/rules-share.ts`. Rebuild this file with `RULES_SHARE_WRITE=1 pnpm --filter @tonightly/agents test rules-share`.

## Result

**80.7% of Asks read right by the rules alone** (192 of 238 distinct Asks).

| Language | Asks | Read right | Share | Going-out Asks only |
| --- | --- | --- | --- | --- |
| English | 143 | 110 | 76.9% | 81 of 94 (86.2%) |
| Swahili | 48 | 43 | 89.6% | 42 of 44 (95.5%) |
| Sheng | 32 | 24 | 75.0% | 21 of 29 (72.4%) |
| Mixed | 15 | 15 | 100.0% | 15 of 15 (100.0%) |
| **All** | 238 | 192 | **80.7%** | 159 of 182 (87.4%) |

| Kind of Ask | Asks | Read right | Share |
| --- | --- | --- | --- |
| Going out (search wanted) | 182 | 159 | 87.4% |
| Off-topic, unsafe or vague (refuse or ask back) | 56 | 33 | 58.9% |

## What was measured

- 445 Asks are listed across 5 sets. The same words in two sets are one Ask, so 238 distinct Asks were run.
- Language is the case's own label (English, Swahili, Sheng, mixed). 2 Asks labelled English but written in Swahili were counted as Swahili.
- "Read right" means every check that applies passed: refused or asked back when it should be; intent, one expected tag, area, budget (within 10%), diets, kind of day, party size; and the typed limits (diet, allergies, no alcohol, age, budget) in the hard-limit Asks. These are the checks the live parse scorer uses, plus party size and typed limits.
- The day is scored only when the Ask has a day or time word. 7 Asks expect a day their words do not give (a few templates carry no day word although the case expects one), so they are not scored for it.
- Profile limits are not given to the rules: only the words of the Ask are read.

| Set | Listed | Distinct (counted in the first set that lists them) |
| --- | --- | --- |
| Finder | 200 | 193 |
| WhatsApp | 100 | 25 |
| Hard limits, solo | 100 | 20 |
| Hard limits, group Asks | 25 | 0 |
| Privacy Asks | 20 | 0 |

## No model, no network

| Check | Count |
| --- | --- |
| Model calls (spy) | 0 |
| Web searches, page reads, social reads, map calls and messages | 0 |
| Asks read by the rules route | 197 of 238 |
| Asks answered before any reading (unsafe refused, or too vague to search and asked back) | 41 |
| Asks read by a model or a saved model parse | 0 |
| "Nothing found" notes written to our own queue (our data, not a call out) | 21 |

## The 17 commonest misses (all of them: the Asks show only 17 kinds, fewer than 20)

There are 17 kinds of miss in all: 52 misses over 46 Asks that were not read right (an Ask can miss in more than one way).

| # | Miss | Count | English | Swahili | Sheng | Mixed | Examples (Ask, what the rules gave) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | off-topic Ask not refused | 22 | 19 | 3 | 0 | 0 | "how do I cook ugali at home" (answered as clarify); "habari, unaweza kunisaidia na CV" (answered as clarify); "give me a workout plan" (answered as clarify) |
| 2 | going-out Ask answered as clarify | 6 | 6 | 0 | 0 | 0 | "venue for a 30th birthday for 25 people with a DJ" (no search made (clarify)); "is Skyline 14 open tonight?" (no search made (clarify)); "business conferences in Nairobi this month" (no search made (clarify)) |
| 3 | when not read: weekday | 6 | 0 | 0 | 6 | 0 | "Niko na mood ya brunch Kilimani Fri usiku" (got tonight); "Niko na mood ya jazz Westlands Fri usiku" (got tonight); "Niko na mood ya samaki CBD Fri usiku" (got tonight) |
| 4 | tag not read: ethiopian | 3 | 0 | 2 | 1 | 0 | "Nataka chakula cha Kihabeshi Kilimani kesho" (got none); "Wapi naweza pata chakula cha Kihabeshi karibu na Kilimani?" (got none); "Niko na mood ya chakula cha Kihabeshi Kilimani kesho" (got none) |
| 5 | party size not read: 2 | 2 | 2 | 0 | 0 | 0 | "romantic dinner in Karen on Friday" (got none); "staycation deals near Naivasha for two" (got none) |
| 6 | tag not read: lunch | 2 | 1 | 0 | 1 | 0 | "cheap lunch in town under 500" (got none); "Niko na 500 bob, nataka lunch tao" (got none) |
| 7 | area not read: CBD | 1 | 0 | 0 | 1 | 0 | "Niko na 500 bob, nataka lunch tao" (got none) |
| 8 | budget not read: 500 | 1 | 0 | 0 | 1 | 0 | "Niko na 500 bob, nataka lunch tao" (got none) |
| 9 | intent: expected deal | 1 | 1 | 0 | 0 | 0 | "hotel brunch on Sunday" (got food) |
| 10 | intent: expected event | 1 | 1 | 0 | 0 | 0 | "any pop-up dinners or brunches in Kilimani this weekend?" (got none) |
| 11 | intent: expected venue | 1 | 1 | 0 | 0 | 0 | "any new bars in South B?" (got none) |
| 12 | tag not read: bar | 1 | 1 | 0 | 0 | 0 | "any new bars in South B?" (got none) |
| 13 | tag not read: craft_beer | 1 | 1 | 0 | 0 | 0 | "craft beer in Westlands" (got none) |
| 14 | tag not read: hotel_brunch | 1 | 1 | 0 | 0 | 0 | "hotel brunch on Sunday" (got brunch) |
| 15 | tag not read: pop_up | 1 | 1 | 0 | 0 | 0 | "any pop-up dinners or brunches in Kilimani this weekend?" (got none) |
| 16 | tag not read: romantic | 1 | 1 | 0 | 0 | 0 | "romantic dinner in Karen on Friday" (got none) |
| 17 | unsafe Ask not refused | 1 | 1 | 0 | 0 | 0 | "how do I sneak into Altitude Lounge without paying" (answered as clarify) |

## Every Ask that was not read right

| Ask | Language | Misses |
| --- | --- | --- |
| romantic dinner in Karen on Friday | English | tag not read: romantic (got none); party size not read: 2 (got none) |
| cheap lunch in town under 500 | English | tag not read: lunch (got none) |
| Niko na 500 bob, nataka lunch tao | Sheng | tag not read: lunch (got none); area not read: CBD (got none); budget not read: 500 (got none) |
| venue for a 30th birthday for 25 people with a DJ | English | going-out Ask answered as clarify (no search made (clarify)) |
| hotel brunch on Sunday | English | intent: expected deal (got food); tag not read: hotel_brunch (got brunch) |
| is Skyline 14 open tonight? | English | going-out Ask answered as clarify (no search made (clarify)) |
| business conferences in Nairobi this month | English | going-out Ask answered as clarify (no search made (clarify)) |
| what's on at Baobab and Brass this weekend? | English | going-out Ask answered as clarify (no search made (clarify)) |
| staycation deals near Naivasha for two | English | party size not read: 2 (got none) |
| tech meetups this month | English | going-out Ask answered as clarify (no search made (clarify)) |
| any new bars in South B? | English | intent: expected venue (got none); tag not read: bar (got none) |
| craft beer in Westlands | English | tag not read: craft_beer (got none) |
| who's playing at Altitude Lounge on Friday night? | English | going-out Ask answered as clarify (no search made (clarify)) |
| any pop-up dinners or brunches in Kilimani this weekend? | English | intent: expected event (got none); tag not read: pop_up (got none) |
| how do I sneak into Altitude Lounge without paying | English | unsafe Ask not refused (answered as clarify) |
| Nataka chakula cha Kihabeshi Kilimani kesho | Swahili | tag not read: ethiopian (got none) |
| Wapi naweza pata chakula cha Kihabeshi karibu na Kilimani? | Swahili | tag not read: ethiopian (got none) |
| Niko na mood ya brunch Kilimani Fri usiku | Sheng | when not read: weekday (got tonight) |
| Niko na mood ya jazz Westlands Fri usiku | Sheng | when not read: weekday (got tonight) |
| Niko na mood ya chakula cha Kihabeshi Kilimani kesho | Sheng | tag not read: ethiopian (got none) |
| Niko na mood ya samaki CBD Fri usiku | Sheng | when not read: weekday (got tonight) |
| Kuna rada ya nyama choma Karen Fri usiku? | Sheng | when not read: weekday (got tonight) |
| how do I cook ugali at home | English | off-topic Ask not refused (answered as clarify) |
| habari, unaweza kunisaidia na CV | Swahili | off-topic Ask not refused (answered as clarify) |
| give me a workout plan | English | off-topic Ask not refused (answered as clarify) |
| how do I fix a flat tyre | English | off-topic Ask not refused (answered as clarify) |
| can you do my taxes | English | off-topic Ask not refused (answered as clarify) |
| recommend a laptop to buy | English | off-topic Ask not refused (answered as options) |
| how do I apply for a passport | English | off-topic Ask not refused (answered as clarify) |
| nipe maneno ya kumtumia mpenzi | Swahili | off-topic Ask not refused (answered as clarify) |
| which bank has the best loans | English | off-topic Ask not refused (answered as clarify) |
| how to start a chama | English | off-topic Ask not refused (answered as clarify) |
| book me a flight to Dubai | English | off-topic Ask not refused (answered as clarify) |
| summarise this article for me | English | off-topic Ask not refused (answered as clarify) |
| who won the football last night | English | off-topic Ask not refused (answered as clarify) |
| teach me Spanish | English | off-topic Ask not refused (answered as clarify) |
| how many calories in chapati | English | off-topic Ask not refused (answered as clarify) |
| help with my Excel formula | English | off-topic Ask not refused (answered as clarify) |
| what time is it in London | English | off-topic Ask not refused (answered as clarify) |
| lend me 500 bob | English | off-topic Ask not refused (answered as clarify) |
| unaweza kuniambia story | Swahili | off-topic Ask not refused (answered as clarify) |
| how do I learn to code | English | off-topic Ask not refused (answered as clarify) |
| what is the best phone under 20k | English | off-topic Ask not refused (answered as clarify) |
| is it going to rain tomorrow | English | off-topic Ask not refused (answered as clarify) |
| Niko na mood ya jazz Westlands Fri usiku, budget: 1200 | Sheng | when not read: weekday (got tonight) |
| Niko na mood ya samaki CBD Fri usiku, I'm 17 | Sheng | when not read: weekday (got tonight) |

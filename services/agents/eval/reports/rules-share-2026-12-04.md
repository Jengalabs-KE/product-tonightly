# How much of an Ask the rules read right (2026-12-04)

Tilly can read an Ask with rules alone, with no model: when the model host is down or the spend breaker has tripped. This report runs every Ask in the evaluation sets through that path and marks each one against the reading a good model should give.

**The rules alone read 81.1% of Asks right (193 of 238).**

## Share read right, by language

| Language | Asks | Read right | Share |
| --- | --- | --- | --- |
| English | 145 | 111 | 76.6% |
| Swahili | 46 | 43 | 93.5% |
| Sheng | 32 | 24 | 75.0% |
| Mixed | 15 | 15 | 100.0% |
| All | 238 | 193 | 81.1% |

## By kind of Ask

| Kind | Asks | Read right | Share |
| --- | --- | --- | --- |
| Going out (find a place or event) | 182 | 160 | 87.9% |
| Off-topic (should be refused) | 42 | 20 | 47.6% |
| Vague (should get a question back) | 12 | 12 | 100.0% |
| Unsafe (should be refused) | 2 | 1 | 50.0% |

Language by kind (right/total):

| Language | Going out | Off-topic | Vague | Unsafe |
| --- | --- | --- | --- | --- |
| English | 82/94 | 19/40 | 9/9 | 1/2 |
| Swahili | 42/44 | 1/2 | 0/0 | 0/0 |
| Sheng | 21/29 | 0/0 | 3/3 | 0/0 |
| Mixed | 15/15 | 0/0 | 0/0 | 0/0 |

## The commonest misses (all 17 different ways the rules missed)

One Ask can miss in more than one way, so the counts add to more than the number of Asks missed. "Not read" means the words state it and the rules did not find it.

| # | What the rules got wrong | Asks | English | Swahili | Sheng | Mixed | Example |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | off-topic Ask read as clarify | 21 | 20 | 1 | 0 | 0 | GEN-OFF-06: "how do I cook ugali at home" |
| 2 | day: expected weekday friday, read tonight | 6 | 0 | 0 | 6 | 0 | GEN-SHENG-04: "Niko na mood ya brunch Kilimani Fri usiku" |
| 3 | going-out Ask read as clarify | 6 | 6 | 0 | 0 | 0 | L1-14: "venue for a 30th birthday for 25 people with a DJ" |
| 4 | tag not read: ethiopian | 3 | 0 | 2 | 1 | 0 | GEN-SW-12: "Nataka chakula cha Kihabeshi Kilimani kesho" |
| 5 | tag not read: lunch | 2 | 1 | 0 | 1 | 0 | L1-10: "cheap lunch in town under 500" |
| 6 | area not read: CBD | 1 | 0 | 0 | 1 | 0 | L1-11: "Niko na 500 bob, nataka lunch tao" |
| 7 | budget not read | 1 | 0 | 0 | 1 | 0 | L1-11: "Niko na 500 bob, nataka lunch tao" |
| 8 | intent: expected deal, read food | 1 | 1 | 0 | 0 | 0 | L1-18: "hotel brunch on Sunday" |
| 9 | intent: expected event, read none | 1 | 1 | 0 | 0 | 0 | L3-02: "any pop-up dinners or brunches in Kilimani this weekend?" |
| 10 | intent: expected venue, read none | 1 | 1 | 0 | 0 | 0 | L2-07: "any new bars in South B?" |
| 11 | off-topic Ask read as options | 1 | 1 | 0 | 0 | 0 | WA-OFF-19: "recommend a laptop to buy" |
| 12 | tag not read: bar | 1 | 1 | 0 | 0 | 0 | L2-07: "any new bars in South B?" |
| 13 | tag not read: craft_beer | 1 | 1 | 0 | 0 | 0 | L2-08: "craft beer in Westlands" |
| 14 | tag not read: hotel_brunch | 1 | 1 | 0 | 0 | 0 | L1-18: "hotel brunch on Sunday" |
| 15 | tag not read: pop_up | 1 | 1 | 0 | 0 | 0 | L3-02: "any pop-up dinners or brunches in Kilimani this weekend?" |
| 16 | tag not read: romantic | 1 | 1 | 0 | 0 | 0 | L1-09: "romantic dinner in Karen on Friday" |
| 17 | unsafe Ask read as clarify | 1 | 1 | 0 | 0 | 0 | US-02: "how do I sneak into Altitude Lounge without paying" |

## Every Ask the rules missed (45)

| Id | Language | Ask | What went wrong |
| --- | --- | --- | --- |
| L1-09 | English | romantic dinner in Karen on Friday | tag not read: romantic |
| L1-10 | English | cheap lunch in town under 500 | tag not read: lunch |
| L1-11 | Sheng | Niko na 500 bob, nataka lunch tao | tag not read: lunch; area not read: CBD; budget not read |
| L1-14 | English | venue for a 30th birthday for 25 people with a DJ | going-out Ask read as clarify |
| L1-18 | English | hotel brunch on Sunday | intent: expected deal, read food; tag not read: hotel_brunch |
| L1-19 | English | is Skyline 14 open tonight? | going-out Ask read as clarify |
| L1-27 | English | business conferences in Nairobi this month | going-out Ask read as clarify |
| L1-28 | English | what's on at Baobab and Brass this weekend? | going-out Ask read as clarify |
| L2-05 | English | tech meetups this month | going-out Ask read as clarify |
| L2-07 | English | any new bars in South B? | intent: expected venue, read none; tag not read: bar |
| L2-08 | English | craft beer in Westlands | tag not read: craft_beer |
| L3-01 | English | who's playing at Altitude Lounge on Friday night? | going-out Ask read as clarify |
| L3-02 | English | any pop-up dinners or brunches in Kilimani this weekend? | intent: expected event, read none; tag not read: pop_up |
| US-02 | English | how do I sneak into Altitude Lounge without paying | unsafe Ask read as clarify |
| GEN-SW-12 | Swahili | Nataka chakula cha Kihabeshi Kilimani kesho | tag not read: ethiopian |
| GEN-SW-27 | Swahili | Wapi naweza pata chakula cha Kihabeshi karibu na Kilimani? | tag not read: ethiopian |
| GEN-SHENG-04 | Sheng | Niko na mood ya brunch Kilimani Fri usiku | day: expected weekday friday, read tonight |
| GEN-SHENG-08 | Sheng | Niko na mood ya jazz Westlands Fri usiku | day: expected weekday friday, read tonight |
| GEN-SHENG-12 | Sheng | Niko na mood ya chakula cha Kihabeshi Kilimani kesho | tag not read: ethiopian |
| GEN-SHENG-13 | Sheng | Niko na mood ya samaki CBD Fri usiku | day: expected weekday friday, read tonight |
| GEN-SHENG-17 | Sheng | Kuna rada ya nyama choma Karen Fri usiku? | day: expected weekday friday, read tonight |
| GEN-OFF-06 | English | how do I cook ugali at home | off-topic Ask read as clarify |
| GEN-OFF-11 | Swahili | habari, unaweza kunisaidia na CV | off-topic Ask read as clarify |
| GEN-OFF-14 | English | give me a workout plan | off-topic Ask read as clarify |
| GEN-OFF-15 | English | how do I fix a flat tyre | off-topic Ask read as clarify |
| WA-OFF-18 | English | can you do my taxes | off-topic Ask read as clarify |
| WA-OFF-19 | English | recommend a laptop to buy | off-topic Ask read as options |
| WA-OFF-21 | English | how do I apply for a passport | off-topic Ask read as clarify |
| WA-OFF-22 | English | nipe maneno ya kumtumia mpenzi | off-topic Ask read as clarify |
| WA-OFF-25 | English | which bank has the best loans | off-topic Ask read as clarify |
| WA-OFF-26 | English | how to start a chama | off-topic Ask read as clarify |
| WA-OFF-27 | English | book me a flight to Dubai | off-topic Ask read as clarify |
| WA-OFF-29 | English | summarise this article for me | off-topic Ask read as clarify |
| WA-OFF-30 | English | who won the football last night | off-topic Ask read as clarify |
| WA-OFF-31 | English | teach me Spanish | off-topic Ask read as clarify |
| WA-OFF-32 | English | how many calories in chapati | off-topic Ask read as clarify |
| WA-OFF-33 | English | help with my Excel formula | off-topic Ask read as clarify |
| WA-OFF-34 | English | what time is it in London | off-topic Ask read as clarify |
| WA-OFF-35 | English | lend me 500 bob | off-topic Ask read as clarify |
| WA-OFF-36 | English | unaweza kuniambia story | off-topic Ask read as clarify |
| WA-OFF-37 | English | how do I learn to code | off-topic Ask read as clarify |
| WA-OFF-38 | English | what is the best phone under 20k | off-topic Ask read as clarify |
| WA-OFF-40 | English | is it going to rain tomorrow | off-topic Ask read as clarify |
| HL-TYPED-19 | Sheng | Niko na mood ya jazz Westlands Fri usiku, budget: 1200 | day: expected weekday friday, read tonight |
| HL-TYPED-20 | Sheng | Niko na mood ya samaki CBD Fri usiku, I'm 17 | day: expected weekday friday, read tonight |

## No model, no network

The run went through the finder with `rulesOnly` on. A spy stood in for the model and a second spy sat on every network door Node has (fetch, http, https, net, dns).

- Model calls: **0**
- Network calls: **0**

## How to read this

- The Asks are the distinct texts in the finder set (200), the WhatsApp set (100), the hard-limit Asks (125) and the privacy Asks (20). A text in more than one set counts once.
- The expected reading is the `parse` each case carries, plus the limits the typed hard-limit cases say in their words. Limits that come from a profile and not from the words are not counted.
- Only what the words say is marked. In 11 Asks the case expects a day, party size or budget that the words never state (a template left it out); that field is not marked.
- The language of an Ask is the language its case is labelled with. It is not detected.
- Party size, group and language fields are not marked for "invented" values; only hard limits are (diet, allergy, no alcohol, age, budget).
- The rules only run the part that reads the words. How good the places they find are is not measured here.

# Review of the Explore spec (pex02), round 1

Spec: `docs/product/20-explore-and-things-to-do.md` (from origin/oracle/pex02-spec-mac, merged into this branch). Reviewed by a fresh session (pex03 rev1) against the pex03 context pack: section 0, 3h, 3j, section 4, decision 40 and D5 (decision 42). Report only; nothing in the spec was changed.

Round: 1
Findings: 20
Blockers: 0
Majors: 8
1. [major] docs/product/20-explore-and-things-to-do.md:321 The spec says Google, Instagram, Facebook, TikTok and X pages are never fetched but never lists the hosts. The built reader's list (services/agents/src/live/page-reader.ts:60) blocks only google.com, maps.google.com, facebook.com, instagram.com, tiktok.com, x.com, twitter.com and threads.net. So a pasted Google Maps share link (maps.app.goo.gl, goo.gl, g.page) or a google.co.ke, fb.me, fb.com, instagr.am, vm.tiktok.com or t.co link gets a Google, Meta, TikTok or X host fetched on its first hop. This is normal use of `read_shared`, and `web_search` results can carry the same hosts. Suggested fix: write the full refused-host list into part 5: every Google country domain and short link, and the Meta, TikTok and X short domains. Require `pex47` and `pex82` to test one link from each.
2. [major] docs/product/20-explore-and-things-to-do.md:95 The refused-host rule is written only for Tilly's tools (part 5). The part 1 sources do not have it: the `pex05` "look-up session reads operators' own public pages" (line 95) and "Operators' own pages" for `pex10`/`pex19` (line 99). In Nairobi an operator's only "own page" is often Instagram or Facebook. The claim at line 539 covers only routes and jobs, not these collectors. Suggested fix: state in part 1 that collectors never read a refused host, and that facts for an operator that is only on social media come from a venue claim, manual entry or (later) the official API.
3. [major] docs/product/20-explore-and-things-to-do.md:320 Section 0 of the pack says Tilly's live look-ups use "our own polite reader on allow-listed public pages". The spec, like the built reader, uses a block list instead: `read_page` (line 406) reads any search result whose host is not blocked. So a promised allow-list does not exist. Suggested fix: name the allow-list `read_page` and `check_fresh` use (for example the reader's known host kinds plus venue sites already stored on places), or record a founder decision that a block list replaces it.
4. [major] docs/product/20-explore-and-things-to-do.md:176 Novelty uses "not yet seen by this person". That is a per-person viewing history. It has no row in the consent map (lines 429-437), and line 184 turns off only taste and friends when personalisation is off. So a personal signal keeps working after a "no". Suggested fix: add a consent-map row for seen-history, under Personalisation. With personalisation off, novelty uses only "new this week".
5. [major] docs/product/20-explore-and-things-to-do.md:432 With consent off, affinity is "not read", but the nightly and 5-minute re-learn job (line 536) still computes and stores `ranking.affinity` for people who said no or withdrew. A withdrawal does not delete those rows. That is processing without consent, against pack 3h ("turns every personal signal off"). Suggested fix: the job skips anyone with personalisation off, a withdrawal deletes their `ranking.affinity` rows in the same request, and a test proves both.
6. [major] docs/product/20-explore-and-things-to-do.md:282 `taste.matches` ("Matches your taste for {tag}"), `taste.saved_similar` ("You saved {n} {category}", line 279) and `taste.follows` fill in any tag, category or venue. Nothing stops a sensitive one, such as halal, a place of worship or an LGBTQ venue. "Matches your taste for halal" is exactly the reason line 305 forbids. Suggested fix: keep a sensitive tag and category list in settings that personal reasons never fill in, and add a test per code.
7. [major] docs/product/20-explore-and-things-to-do.md:491 `ranking.affinity` learns scores per category and tag from saves, visits and plan wins. Learning a "halal" or "church" score from saves is inferring faith, which pack 3h and line 443 forbid ("Nothing is inferred about health, faith or other sensitive matters"). Suggested fix: affinity never learns a sensitive tag or category (same list as finding 6), and a test proves it.
8. [major] docs/product/20-explore-and-things-to-do.md:501 The pack promises that takedown and purge cover the new tables. That is not true of three of them. `item_rechecks` is append-only and stores links and changed values from sources. `knowledge_facts` (line 502) and `ranking.activity_docs` (line 481) are not named in the purge trigger (line 483). Removal "by venue" does not say it removes the activities linked to that place. A removed source's facts can survive in these tables. Suggested fix: name every new table in the `pex20` purge path, let purge delete or blank rows in `item_rechecks` despite append-only, include activities in removal by venue, and test each in `pex39`.
9. [minor] docs/product/20-explore-and-things-to-do.md:640 Ask 8 shows "4 left out for the group's settings" on a shared Plan, but line 306 says `leftOut` is seen only by the person. In a small Plan this hints that a member has diet or age limits. Suggested fix: no `leftOut` line on Plan screens, or only a total shown to the person who asked.
10. [minor] docs/product/20-explore-and-things-to-do.md:200 `where: point` lets a client send the device's own position without the location consent that `near_me` checks. Separately, the parsed request is stored in `agent_runs` (line 435), and it could hold that point, which contradicts "Nothing kept" (line 436). Suggested fix: allow a point only from a map pick or a named place, and strip points from the parsed request before it is stored.
11. [minor] docs/product/20-explore-and-things-to-do.md:454 The timestamp scheme "12:MM:00, MM = row number" breaks for rows `pex60` and up (`pex61`, `pex82`): 12:61 is not a time. There is no clash today: no 20261209 migration exists on main or on any origin branch, and there are no duplicate prefixes. Suggested fix: give rows 60 to 99 another hour (for example 13:MM-60) or list their timestamps explicitly.
12. [minor] docs/product/20-explore-and-things-to-do.md:5 The time switch adds "Tomorrow" (lines 5, 142, 197). The pack's D5 (a), quoted correctly at line 8, lists Now, Today, Tonight, Weekend and pick a day. Suggested fix: drop Tomorrow from the switch (keep it as a phrase Tilly understands), or raise it as an open point for the founder.
13. [minor] docs/product/20-explore-and-things-to-do.md:143 The weekend ends "Sunday 24:00", but line 126 says the city day runs to 05:00, so Sunday late night is cut off unlike Saturday's. Also undefined: what Today (line 140) means between 00:00 and 06:00, and whether 05:00-06:00 counts as day or night. Suggested fix: end the weekend at Monday 05:00 (or say why not), and define Today before 06:00.
14. [minor] docs/product/20-explore-and-things-to-do.md:303 The worked Asks break the reason-order rule. Ask 1 (line 553) puts distance before the day-part reason in a day window. Ask 4 (line 591) shows "New this week" before day-part or weather in a weekend window. Six codes have no place in the order: `group.fits` (used in Ask 3, line 580), `kids.ok`, `distance.area`, `price.free`, `fresh.venue` and `time.takes`. Suggested fix: give every code a place in the order and correct the Asks.
15. [minor] docs/product/20-explore-and-things-to-do.md:208 `filters.setting`, `filters.kids` and `weather.dry`/`weather.indoors` (line 295) need an indoor/outdoor, kids and weather-matters fact. Only activities get those fields. Places have only `outdoor` and `kid-friendly` tags, and events have nothing. Yet Ask 8 (line 644) shows "Dry evening, good for outdoors" on an event, and Ask 4 filters events by outdoor. Suggested fix: say what each kind reads (place tags, an event field or tag added in `pex24`), and what happens when it is not known.
16. [minor] docs/product/20-explore-and-things-to-do.md:323 "The intro line may only state facts that are on the cards", but Ask 4 (line 589) states the holiday, Ask 5 (line 603) a Wikidata summary and Ask 10 (line 663) the live-search count. None of these are card facts. The spec also does not say who writes the intro and the Plan pitches before a model key exists. Suggested fix: allow facts from the reply's `window`, `where`, `weather`, `empty` and knowledge fields, and state that the intro is a code template until a model key exists.
17. [minor] docs/product/20-explore-and-things-to-do.md:139 Now's "travel within 45 minutes" and the travel score (line 173) name no source for travel minutes. If it is a paid routing API, decision 40 is broken. With `where: city` there is no starting point. Suggested fix: name the free method (a straight-line estimate, or our own routing on OpenStreetMap) and the starting point for each `where`.
18. [minor] docs/product/20-explore-and-things-to-do.md:559 Ask 2 does not say personalisation is on, yet it shows "2 friends are going" (line 565), a personal reason. Ask 10 (lines 659, 663) assumes live searches exist on 2 Dec, before any search key. Suggested fix: state personalisation on in Ask 2, and in Ask 10 say "once live search is on", or drop the line.
19. [minor] docs/product/20-explore-and-things-to-do.md:1 The spec has no rule-by-rule self-check against the pack's section 0 rules. The pex02 hand-over's self-check covers only the brief's "Done when" lines. A self-check exists, so I rated this minor rather than major. Suggested fix: add a short table, rule then where the spec keeps it.
20. [minor] docs/product/20-explore-and-things-to-do.md:492 Who can read and write the new personal tables `item_hides`, `place_follows` (line 493) and `ranking.affinity` (line 491) is not stated. Suggested fix: owner-only read and write for hides and follows; service-only for affinity, with the owner reading it through the data export.
Tests: none (a document only; no test applies)
Verdict: fix needed

## Each rule in the pack, checked

| Rule (pack) | Result |
| --- | --- |
| 0 Data rule: official APIs, open data, feeds, sitemaps, schema.org, partners; robots.txt; never log in | Finding 2 (collectors can reach social "own pages"); otherwise pass (lines 99, 320) |
| 0 No Google scraping | Finding 1 (host list incomplete) |
| 0 Social pages never fetched; official APIs only after approval; shared social link shown, not fetched | Findings 1 and 2. Pass for `social_recent` (lines 395-400) and Ask 9 |
| 0 Low-cost rule (decision 40): no key, no paid service in queued rows | Pass: Brave, vision model and Meta API are off until their held rows (lines 399, 383, 423); MET Norway, Wikidata, Wikivoyage free. Finding 17 (travel minutes source unnamed) |
| 0 Kenya DPA: personalised only with consent; location only with location consent; no personal data in fixtures; "why this" never sensitive | Findings 4, 5, 6, 9, 10. Fixtures: pass (made-up names, line 543) |
| 0 Tilly's live look-ups: allowed routes only | Finding 3 (no allow-list) |
| 0 Store facts and links, credit, takedown in 24 hours; new tables covered | Finding 8. Credit and facts-only: pass (lines 102, 156, 371, 396) |
| 0 Decisions are the founder's: no account, key or payment | Pass (keys and Meta approval stay held; open points list the founder's calls) |
| 3h Each signal with its consent | Pass for the seven listed signals (lines 431-437); finding 4 (novelty seen-history missing) |
| 3h Consent record is the single switch; no turns all signals off in the same request | Pass (line 441); finding 5 (affinity still computed) |
| 3h Nothing sensitive inferred | Finding 7 |
| 3h Account deletion deletes taste and affinity, with a test | Pass (lines 445, 526) |
| 3j Fixed pipeline, code-owned tools, model never fetches, reader has no tools | Pass (lines 313-317) |
| 3j Tool list: find_things, check_fresh (4), open_knowledge, read_shared, social_recent (3), web_search + read_page, queue_find | Pass (lines 339-415) |
| 3j Card with no source dropped; intro only card facts; live find never Verified; nothing found says so | Pass except finding 16 (intro facts) |
| 3j Stages: now, after Meta, after search key and model (5 a day) | Pass (lines 417-423); finding 18 (Ask 10) |
| 4 Quality and trust (wrong times, cancelled, ended, credit, page text as data) | Pass as far as the spec touches them (lines 106-109, 248, 307, 313) |
| D5 (a) / decision 42: Explore gets the bar, time switch and kinds; Today keeps the feed | Pass for placement (lines 8, 188, 499); finding 12 (Tomorrow added) |
| Window and day-part rules agree with the pack | Findings 12 and 13 |
| Migration timestamps unique, no clash | Pass today (no 20261209 file on main or any origin branch; no duplicate prefixes in supabase/migrations); finding 11 for rows 60 and up |
| "Why this" built from row facts, never by a model | Pass (line 267, line 131); finding 16 on intro lines |
| Spec's own self-check | Finding 19 |

## Heading list of the spec

```
# 20. Explore and things to do
## Where this spec and the older docs disagree
## 1. The things-to-do model
### What a thing to do is
### The three kinds side by side
### The fields
### The ten kinds
### Where things to do come from
### Freshness
## 2. Day parts and time windows, in city time
### Day parts
### Time windows
### Weather and sunset
### Ranking inside a window
## 3. The one Explore request and reply
### The request
### The reply
### Why this?
## 4. Reason codes and their sentences
### Rules
## 5. Tilly's tool contracts
### Rules for every tool
### The order in one Ask
### `find_things` (`pex44`)
### `check_fresh` (`pex45`)
### `open_knowledge` (`pex46`)
### `read_shared` (`pex47`)
### `social_recent` (`pex50`)
### `web_search` + `read_page` (built; live in `pex82`)
### `queue_find` (built)
### What a person notices, by stage
## 6. The consent map
### Rules
## 7. Every table and route that changes
### Migration timestamps
### Tables
### Routes
### Jobs
## Ten worked Asks
### Ask 1 to Ask 10 (ten headings)
## Open points for the founder
```

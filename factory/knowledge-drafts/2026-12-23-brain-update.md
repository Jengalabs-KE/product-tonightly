# Plansy brain update, 23 Dec 2026

**DRAFT, not approved. The live files in factory/knowledge/ are unchanged.**

The brain was built on 2 Dec from commit `9f03198`. Many commits and decisions 44 to 57 have landed since. Short paths below are inside `factory/knowledge/`.

## Owner and Last checked lines (all 13 files)

Add under each title. Set the date to the day of approval.

- `MAP.md`, `README.md`, `decisions.md`, `people.md`, `rules.md`, `skills/README.md`: `Last checked: 2026-12-23`
- Same files except `MAP.md` (it has one): `Owner: Founder of Jenga Labs` (the owner `MAP.md` uses)
- The six department READMEs and `departments/_department/README.md`: `Last checked: 2026-12-23` (they have an Owner line)

## MAP.md

**Priorities.** Current item 1 starts: "**Build the beefy MVP and prove one thing:**". Keep its text. Add this above it and renumber:

> **Finish Plansy:** source jobs running on their own, screens and premium feel done, a month of marketing content with videos ready, and real testers (3 or 4 groups, made-up venues for bookings). Going live to everyone is a separate decision. (source: `DECISIONS.md` #54; `plan/24-finish-plan-2026-12-22.md` sections 1 and 4)

Source: #54 (22 Dec) is newer than the 30 Nov priority.

**Dates.** Current: "**Dates:** paper pilot Fri 11 Dec 2026, friends alpha Mon 18 Jan 2027, freeze Mon 15 Feb, closed beta Mon 1 Mar, public Nairobi launch Fri 2 Apr 2027."

> **Dates:** friends alpha 18 Jan 2027 and freeze 15 Feb 2027 (both to confirm), closed beta 1 Mar 2027, public Nairobi launch 2 Apr 2027. Test groups start about 24 Jan 2027 (an estimate). (source: `DECISIONS.md` #3; `plan/13-mvp-and-phases.md`; `plan/24-finish-plan-2026-12-22.md` sections 3 and 4)

Source: plan/24, "Order and timing". The pilot and alpha dates are in question 1.

**Nothing paid.** Current: "no paid hosting, keys, vendors or store accounts in the 2 to 8 Dec sprint."

> Nothing paid until the founder says Plansy goes live: free tiers or local only, no paid hosting, keys, vendors or store accounts. No bookings, messages or calls to real venues; demo venues only. (source: `DECISIONS.md` #40; `plan/24-finish-plan-2026-12-22.md` section 6)

**Look reference.** Current: "Today holds the feed; Prototype v2 is the look reference. (source: `DECISIONS.md` #41, #42, #43, set 2 Dec 2026)"

> Today holds the feed. Prototype v3 is the reference for the screen builds. The premium feel is part of "finished". (source: `DECISIONS.md` #42, #43, #48, #54; `plan/23-premium-feel-and-motion.md`)

**Which source wins, item 1.** Current: "(for example #41 changes #32's tab labels, #35 changes #24)"

> (for example #46 replaces parts of #24 and #35, and #55 changes #2 and #22)

**Where to look next.** Add a row: `| The plan to finish | plan/24-finish-plan-2026-12-22.md |`

## decisions.md

Current: "Decisions 39 to 43 are dated 2 Dec 2026." Add after it:

> Decisions 44 to 57 are dated 2 to 22 Dec 2026.

Current: "Two numbers are changed by a later row: #24 is changed by #35, and #32's tab labels are changed by #41."

> Changed by a later row: #2 and #22 by #55; #24 by #35 and #46; #35 in part by #46; #32's tab labels by #41.

Source: `DECISIONS.md` rows 24, 35, 55.

Add these rows (source: the same number in `DECISIONS.md`):

| No. | What it settled | Date |
| --- | --- | --- |
| 44 | On staging only, any phone number signs a tester in; never possible in production | 2026-12-02 |
| 45 | Go on the review feedback (`plan/17`, `plan/19`), with design, architecture and UX rounds | 2026-12-08 |
| 46 | Place data: free sources plus open-source scrapers, with guardrails; the founder takes the terms-of-service risk | 2026-12-08 |
| 47 | New database read access approved for two named source tasks only | 2026-12-11 |
| 48 | Prototype v3 approved as the reference for the screen builds | 2026-12-13 |
| 49 | "Are you still coming?" rides on the day-of reminder; no extra notification | 2026-12-13 |
| 50 | "Tell me if a table or ticket frees up" alerts: in the plan class, at most 3 on per person | 2026-12-13 |
| 51 | Trend job session custody: the founder accepted the named risk (see the register) | 2026-12-13 |
| 52 | All 13 sources on and the data pipeline runs; nothing paid. A source that needs a paid plan or the founder's own login waits for him | 2026-12-14 |
| 53 | Luma, Google Trends, Reddit, Meetup, allevents.in on. Reddit and Meetup wait for accounts; allevents.in is confirmed again before a reader is built. The limits in #46 still apply | 2026-12-22 |
| 54 | What "finished" means; share of usage; first testers | 2026-12-22 |
| 55 | Nucleus Cloud Limited owns the store, Meta and other accounts (changes #2, #22) | 2026-12-22 |
| 56 | The repository stays public: no keys, client data or real people's data | 2026-12-22 |
| 57 | "I decide": guests may suggest, only the organiser decides; 20 joins an hour per link | 2026-12-22 |

## README.md

Current: "Index of the founder's decisions 1 to 43, one line each."

> Index of the founder's decisions 1 to 57, one line each.

Add under "Limits of this brain", after the 2 Dec bullet:

> - Updated on 23 Dec 2026 for decisions 44 to 57.

## rules.md

**Rule 1.** Current starts: "Place and review data follows `docs/product/08-places-data-plan.md`: a swappable paid vendor, Overture Maps and OpenStreetMap, ..."

> - Place and review data follows `docs/product/08-places-data-plan.md` and `DECISIONS.md` #46. Free sources first (Overture, OpenStreetMap, Foursquare open places, venue claims, partner feeds, our own Takes), plus open-source scrapers for venue and event sites, Google Maps public pages, TikTok public trend pages, and one social source on the founder's own login, which he enters himself; agents never see or type his password. Public pages only except that login. Never get past bot protection, CAPTCHAs, logins or rate limits; no fake or bought accounts; no paid unblocking or proxies. If a site blocks us, that source stops and the founder is told. Other limits: slow rates with back-off. Store venue facts and trend counts only, never reviewers' or posters' names, handles or photos of people. Each source has a tag, provenance and a kill switch. Credit sources, honour takedowns within 24 hours, check each licence and run AGPL tools as separate jobs. (source: `CLAUDE.md` rule 1; `DECISIONS.md` #46; `plan/24-finish-plan-2026-12-22.md` section 3, step 3; gate: the vendor kill switch and purge in `services/vendor-import/README.md`; vendor data is off by default)

**Branches.** Current: "`main` moves only on the founder's Mac."

> `main` moves on the founder's Mac, or from the one Plansy merge seat on the build server, by fast-forward only. (source: `CLAUDE.md`, "Where work happens", 4 Dec 2026)

**Add under "Takedowns and trust":**

> - The repository is public. No keys, client data, tester names or other real people's data go in. (source: `DECISIONS.md` #56; `plan/24-finish-plan-2026-12-22.md` section 7; process)
> - In "I decide" plans a guest's suggestion is never a vote and never changes the plan by itself; only the organiser decides. It is never sent to a model or a venue. (source: `DECISIONS.md` #57; process)

## people.md

- Founder row. Current: "merges to `main` (on the founder's Mac)". Proposed: "merges to `main`". Source: `CLAUDE.md`, "Where work happens".
- Mac orchestrator row. Current: "Merging reviewed branches into `main`". Proposed: "Merging reviewed branches into `main` (or the server merge seat does; one lander at a time)". Source: `plan/24-finish-plan-2026-12-22.md` section 6.
- Add row: `| Server merge seat | Fast-forward merges to main from the build server, this repo only | Branches reviewed clean | What has landed |`. Source: `CLAUDE.md`, "Where work happens".

## departments/build/README.md

- Current: "Owner: Founder (merges to `main` are done by the Mac orchestrator on the founder's Mac)". Proposed: "Owner: Founder (merges to `main`: the Mac, or the server merge seat)". Source: `CLAUDE.md`.
- Current end of the plan fact: "the beta scope `plan/13-mvp-and-phases.md`." Add: "The finish plan is `plan/24-finish-plan-2026-12-22.md`."
- Add fact: "Services also hold the source jobs (`services/gmaps`, `services/scrapers`, `services/venue-crawl`, `services/own-import`). Server set-up is in `infra/`." Source: those folders.
- Add fact: "Testers sign in with invite codes where `TESTER_CODES` is set." Source: `STATUS.md`, 23 Dec, "invite codes for testers"; `docs/ops/TESTER-CODES.md`.

## departments/places-data/README.md

- Current: "A paid vendor is a swappable fallback, off by default." Add before it: "Open-source scrapers are also allowed, within the guardrails of `DECISIONS.md` #46." Source: #46.
- Current: "The founder decides after the 10 Jan 2027 coverage test: the vendor path or a Google Places key, never both." Proposed: "The paid vendor pull is on hold (#46). Whether the 10 Jan fallback still stands is open. If it does: the vendor path or a Google Places key, never both." Source: `DECISIONS.md`, founder to-do 6.
- Current: "Never scrape logged in or get around bot protection, CAPTCHAs, logins or rate limits." Proposed: "Never get around bot protection, CAPTCHAs, logins or rate limits, and no paid unblocking or proxies. The only logged-in source is the one on the founder's own login." Source: #46.
- Current: "Founder's-risk sources stay listed but off." Proposed: "A source is on only when a decision covers it (#52, #53) and every rule the repository sets for it is met. The rest stay off, with reasons in `docs/research/SOURCE-SWITCHES-2026-12-22.md`; those that robots.txt rules touch stay paused (`plan/24` Q10). A source that needs a paid plan or his login waits for him. Being allowed is not the same as running: check `STATUS.md`. If a site blocks us, that source stops and the founder is told." Source: #52, #53; `plan/24` section 3, step 3; `STATUS.md`, 23 Dec, Luma and Google Trends.

## departments/brand-design/README.md

- Current: "Read this README, `brand/`, and `design/prototype-v2/`." Proposed: "Read this README, `brand/`, `design/prototype-v3/` and the kit rules in `design/prototype-v2/KIT.md`." Source: #48; `design/prototype-v3/README.md`.
- Current: "Prototype v2 is approved as the reference for the UI kit." Add: "Prototype v3 is approved as the reference for the screen builds." Source: #48.
- Add skill row: `| Use Prototype v3 | design/prototype-v3/README.md |`

## departments/trust-and-safety/README.md

Add fact:

> - Staff can remove a phone number from a reported guest suggestion. Guest suggestions on "I decide" plans stay off in production. (source: `STATUS.md`, 23 Dec, idecide-phone and idecide-suggest)

## departments/legal-privacy/README.md

Add fact:

> - The privacy check for the first 20 testers says: do not invite real people yet, six things come first. It is a draft, not legal advice. (source: `docs/legal/19-tester-privacy-check.md`)

## skills/README.md

Add rows. Keep the "Missing" note: `START-ON-SERVER.md` is still not in the repo.

| Skill | When to use it | File |
| --- | --- | --- |
| Stand up staging | To run the private test copy | `docs/ops/STAGING.md` |
| Tester invite codes | Before switching tester sign-in on | `docs/ops/TESTER-CODES.md` |
| Something broke | Outage, restore, full disk, key change | `docs/runbooks/README.md` |
| Use Prototype v3 | To build a screen to the approved look | `design/prototype-v3/README.md` |

## Links

No broken Markdown links. The one missing file named is `START-ON-SERVER.md`, already flagged.

## Questions for the founder

1. Do the friends alpha (18 Jan) and freeze (15 Feb) dates still stand? `plan/13` has them; `plan/24` does not repeat them and puts test groups at about 24 Jan. Did the 11 Dec paper pilot happen? We found no record.
2. When does the curator start? `plan/13` N-16 recommends 18 Jan, and #39 took the recommendations. `people.md`, `departments/curation` and `ops/handbook/CURATOR-HANDBOOK.md` say 1 Feb. `plan/24` Q23 (who checks data in the beta) is open.
3. `CLAUDE.md` calls the repository private. #56 says it stays public. Should `CLAUDE.md` be corrected?
4. `HANDOFF.md` is still dated 29 Nov, and both `CLAUDE.md` and `MAP.md` say to read it first. Update it now (`plan/24` PF40), or point to `STATUS.md` and `plan/24`?
5. Does the 10 Jan paid-vendor fallback still stand?
6. Staging sign-in with any number (#44) and personal invite codes (`plan/24` PT1): does #44 still apply once outside testers join? The register has no newer row.
7. `departments/places-data` marks its data class "red. Owner to confirm." Do you confirm?

## Count

Files changed: 13. Files with no change needed: 0 (`departments/curation` and the department template get only the Last checked line). Questions: 7.

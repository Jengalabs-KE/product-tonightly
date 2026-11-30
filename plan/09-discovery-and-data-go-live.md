# 09. Discovery and data go-live: the plan for "always fresh" and "finds anything"

> **Newer plan (30 Nov 2026):** `plan/10-cheap-discovery-plan.md` replaces the sources, costs and vendor steps below with a cheaper design (official social APIs, own crawler, batch AI, vendor as an off switch); the curator and beta timeline here still stand.

Written 30 Nov 2026. Pulls together what is spread over `docs/product/08`, `16`, `17`, `plan/03`, `plan/04` (B02, B21, B26, B27, B28, B38) and `plan/08`. Figures marked [S] are sourced in those files, [A] are assumptions.

## The goal

By the closed beta (Mon 1 Mar 2027) Plansy shows every venue in Nairobi with fresh ratings, and every event worth going to this week, each checked by an agent or a person, each linking to its ticket or venue page. After that it stays fresh by itself every night, and every search a user makes adds to it.

## Where the data comes from

| Layer | What it gives | How | Status (30 Nov) |
| --- | --- | --- | --- |
| 1. Open map data | All 57,837 Nairobi places (names, categories, locations) | Overture Maps import, free, open licence | **Live** (B01) |
| 2. Bought venue data | Google Maps ratings, review counts, hours, phone, website, up to 5 short review excerpts per place | Vendor file (Apify-type), founder buys it, at his own risk | Import built now (B27); **buy by 18 Jan** |
| 3. Public calendars | Events from Luma, venue and organiser iCal/RSS feeds | Discovery pipeline, nightly | Readers built (B02); **nightly run building now (B26)** |
| 4. Public web pages | Events and venue details from websites (machine-readable event and business data, then AI extraction from the page) | Discovery pipeline, logged out, robots.txt respected | Built (B02); AI extraction waits for a model key (B26) |
| 5. Posters | Flyers forwarded on WhatsApp or uploaded, read by AI into an event | Poster-to-event | Built with a stub; needs the model key (B26) |
| 6. Submissions and claims | Organisers list events; venues claim and fix their page | Site forms, venue page, WhatsApp claim | **Built** (B05, B20, B22, B31) |
| 7. Live search ("finds anything") | Whatever a user asks for that we don't have yet; each new find goes to the queue | Tilly: our data first, then web search and page reader | Agents built (B04); **go-live next (B28)**, needs keys |
| 8. Social (Instagram, TikTok) | Instagram-only events and openings | V1: vendor collection of about 300 business accounts daily; at launch: forwarded posters plus the curator | V1 |
| 9. Our own users | Takes (reviews), check-ins, votes, saves | The app | Built (B30); grows from the beta |

Rules for every layer (repo `CLAUDE.md`, rule 1): logged-out public pages only, robots.txt respected, never get around blocks, CAPTCHAs or logins; store facts and links, credit the source; takedown within 24 hours; review text on in beta, off at public launch (decision #24).

## How an item goes live

1. A source reader fetches it (nightly, or when a user searches).
2. It is cleaned into one record and matched to what we already have (no duplicates).
3. It gets a confidence score (how trustworthy the source is, how many sources agree, how complete, how recent).
4. Score 0.9 or more: published automatically. Below: the checking queue in the admin console (B21), where the curator approves, edits or rejects. "Opening soon" and closures always go to a person.
5. Every night the agents re-check live items for cancelled, sold out, moved or closed.

## Timeline

| When | Step | Who |
| --- | --- | --- |
| Now – 6 Dec | B26 nightly run and database writer; B27 vendor import with kill switch; B21 admin queue merged | Agents (server) |
| By 14 Dec | **Model key** with a $50 limit for December, so extraction, the poster reader and Tilly can be tested live | Founder |
| 14 Dec – 3 Jan | B26 runs every night on staging for 7 days with a report (found, auto-published, queued, held, errors, cost); B28 Tilly go-live on real data | Agents |
| By 3 Jan | **Web search key** (Brave, about $5 per 1,000 searches [S]) and **page reader** (Firecrawl, about $0.004–0.02 a page [S]) | Founder |
| By 18 Jan | **Buy the Nairobi vendor pull** (about $75 once [S]); B27 imports it; Google ratings and hours appear on every matched place | Founder, then agents |
| By 1 Feb | **Curator starts** (about 30 hours a week at first, KSh 45,000 a month [S]); B38 builds the curator's tools: top-500 venue checklist, 12 curated collections, recurring-events table, source list with risk tiers, partner hotel offers, business-event sources | Founder hires; agents build tools |
| 1 – 28 Feb | Hub fill: 500 venues hand-checked, 12 collections live, the 2027 recurring events (fairs, summits, festivals) entered, 20 venues opted in to WhatsApp booking | Curator, founder, venue lead |
| 1 Mar | **Closed beta** with a full, fresh Nairobi | |
| March | Every user search grows the hub; weekly freshness report | Agents, curator |
| V1 (from about July 2027) | Social collection (Instagram, TikTok business accounts via a vendor, about $15–30 a month [S]); deep social search in Tilly | Founder decides; agents |

## What it costs (one city)

| Item | Monthly | One-off |
| --- | --- | --- |
| AI extraction for the hub | $75–150 in Feb, then $150–300 [S] | |
| One-off AI enrichment of 10,000 places | | about $200 [S] |
| Vendor refresh (ratings and counts) | $15 [S] | $75 Nairobi pull [S] |
| Social collection (V1) | $15–30 [S] | |
| Tilly live search for users | grows with users, about $0.10 per monthly user [C] | |
| Curator | KSh 45,000 (about $350) [S] | |
| **Hub total, one city** | **about $220–400 plus the curator** [S] | |

## What the founder needs to do

1. Model provider key with a hard spending limit (by 14 Dec).
2. Web search and page-reader keys (by 3 Jan).
3. Apify (or chosen vendor) account and the Nairobi pull (by 18 Jan).
4. Hire a part-time curator (start by 1 Feb).
5. Later: decide the social collection for V1.

## Risks and what we do

| Risk | What we do |
| --- | --- |
| A site blocks us or complains | Honour it at once (takedown list); never get around a block; the source breaker switches a source off |
| Google or the vendor's legal risk (founder accepted) | Store facts, not copies; review text off at public launch; one-step purge of all vendor data (B27) |
| Wrong or stale listings | Confidence threshold, human check for opening and closing, nightly re-checks, user reports |
| AI costs run over | Hard limit on the key; per-user caps and a daily budget breaker (B28) |
| Instagram-only events missed at launch | Forwarded posters, curator, organiser submissions; social vendor in V1 |

# Review: pex01, round 2 (Explore source facts note)

Reviewed: the fix diff `git diff ff8533cb c5586695` on `oracle/pex01` (tip 332f1284). Reviewer ran as fable, high. A fresh session; it did not write the note or the fix. Report only; nothing in the work was changed.

The note is `knowledge/research/2026-12-explore-source-facts.md`. Row n of the site table is line 36 + n.

```
Round: 2
Findings: 6
Blockers: 0
Majors: 1
1. [major] knowledge/research/2026-12-explore-source-facts.md:49 Row 13 (Westgate, the only site "yes") says "no for the /cinema/ pages (film times)", and row C3 (line 73) answers the [U] mark on cinema times with "Westgate bars its /cinema/ pages". The film times are not under /cinema/. They are in plain page text at `/movies/today-lineup` (page title "Today's Movie Lineup and Showtimes"), and film pages are at `/movies/<name>`. robots.txt does not bar `/movies/`; it bars the booking steps (`/seat-plan`, `/checkout/`, `/cinema/`). So by the note's own rule the film line-up and times are part of the "yes", yet the note tells the reader they are a "no". A reader part switched on for "the open pages" would read film times that the founder, going by this note, believes are left out; and the [U] answer on cinema times rests on a wrong fact. Fix: in row 13 say which paths hold what (open: store, event and `/movies/` pages; barred: the booking steps), and give one clear verdict for film titles and times (yes by the rule, or "ask the founder" if he wants cinemas asked first). In C3 say: no feed, but one cinema's times are on a page that robots.txt allows and whose terms do not bar reading.
2. [minor] knowledge/research/2026-12-explore-source-facts.md:22 The Wikidata and Wikivoyage rows say "no fixed number for reads". The cited rules page itself says requests to Wikimedia sites are also under "API rate limits" and links to https://www.mediawiki.org/wiki/Wikimedia_APIs/Rate_limits (last edited 8 Nov 2026), which gives fixed numbers: 200 requests a minute for a reader that is not signed in and sends a proper User-Agent, 10 a minute with no such name, at most 3 requests at once, and obey Retry-After on HTTP 429. `pex46` relies on these rows. Round 1 minor 11 is fixed only in part. Fix: cite that page and put the numbers in both rows.
3. [minor] knowledge/research/2026-12-explore-source-facts.md:33 The proof for the nine changed addresses is only in the hand-over ("with the proof in the hand-over"), a file that is not part of the note. Rows 5 and 21 (lines 41, 57) do not say in the note that the address itself was never proven on the site. Fix: one short proof line per changed row in the note. Rows 11 and 21 can now be proven on the site (see Spot-check): row 11 can drop "confirm the address"; row 21 has a readable robots.txt and a terms page from another network. Row 5 stays outside proof only; say so in the row.
4. [minor] knowledge/research/2026-12-explore-source-facts.md:49 Row 13's terms cell leaves out lines that set the edge of the "yes": the copyright clause says "ALL RIGHTS RESERVED" and covers the owner's "information and material ... together with its arrangement"; the terms can change "at any time ... without notice"; and the page says "Last updated: 25 October 2026". Fix: say in the verdict "facts and links only: no copied text, pictures or whole lists", and record the "last updated" date so a later check can see a change.
5. [low] knowledge/research/2026-12-explore-source-facts.md:25 The MET Norway row is right but leaves out rules that `pex33` will need: cut coordinates to at most 4 decimals (5 or more return HTTP 403 on new products), do not send requests on the hour, support gzip, and apps should call through our own server, not direct. The terms were last revised on 5 Nov 2026. Fix: add them to the limits cell.
6. [low] knowledge/research/2026-12-explore-source-facts.md:60 Row 24 (Nairobi Now, proposed): the blog's newest post is dated 25 Apr 2026, more than seven months ago, with about seven posts in 2026. It is a slow source for a listing guide. Fix: say so in the row, so the founder can weigh it when he confirms the list.
Tests: pass
Verdict: fix needed
```

## Round 1 majors: fixed or not

| # | Round 1 major | Now | Evidence |
| --- | --- | --- | --- |
| 1 | Eight rows said "no" for addresses that do not exist | Fixed | No row keeps a dead address. I read robots.txt on rows 8, 10, 13, 22, 23 and 24 today; each answered as the note says. Rows 11 and 21 are proven on the site from this network (below). Row 5 gave the same certificate error here |
| 2 | Row 11 was a betting site | Fixed | `grep -c -i -E "gardencitymall\.co\.ke\|betting"` on the note prints 0. The row holds only the robots.txt result of the new address and "Not fetched" for terms |
| 3 | Ticketsasa row cleared the events terms | Fixed | Row 17 says only the flight-booking terms were found and the events terms could not be read; "ask the founder". The home page today has one terms link, and it opens the bookings host |
| 4 | Four [U] marks and free model tiers had no row | Fixed, with finding 1 | Rows C1 to C5e exist, each with a page and date or "could not be read". C4 and C5a to C5d match the pages (below). C1 and C2 say plainly they rest on search results and are "ask the founder", which the done line allows. C3 rests on a wrong fact (finding 1) |
| 5 | MET Norway was a plain "yes" | Fixed | Verdict: "yes, once the founder has read and accepted the terms and has chosen the company contact for the User-Agent". The limits cell holds the contact rule and the "human in authority" rule. Both match the terms page today |
| 6 | Quicket was "no" | Fixed | Row 19: "ask the founder (decision D1)". robots.txt today: named groups only, no general group; `Python-urllib`, `httplib` and `wget` are named |

Round 1 minors: 7 fixed (the rule at the top now treats a missing or empty robots.txt and "not checked from here" as "ask the founder"). 8 fixed (Luma split, exception quoted). 9 left for the founder by design, and said so in the note. 10 fixed (terms pages named). 11 fixed in part (finding 2). 12 fixed.

## Judged, as the brief asked

- **Rows 5, 11 and 21 (outside proof only).** Acceptable. None of the three is a "yes"; each is "ask the founder". Rows 11 and 21 could be read from this network and are the organisations' own. Row 5 could not be read here either; a web search result (the Alliance's own 2019 catalogue) names the same address. The gap left is where the proof is written (finding 3).
- **Row 11.** Holds nothing read from the betting site.
- **Rows 23 and 24.** Both are real listing sites and both rows are marked "proposed, for the founder to confirm" with "ask the founder". Fair. See finding 6 for row 24.
- **Row 13, the only site "yes".** The address is the mall's own. robots.txt and the terms page read today match the row. No clause bars copying or automated reading; the security clause bars breaking in, not reading. So the "yes" for facts and links is supported by the note's rule. Its edge is wrong for film times (finding 1) and loosely worded (finding 4). The note's own line "No reader should be switched on from this note without the founder's word" still stands and should stay.
- **No other row says "yes" without support.** Section A: Overpass was not in the diff; the three conditional "yes" rows match their pages, but for the Wikimedia limit (finding 2). Section C holds no "yes".
- **Rules.** No personal data and no secrets in the note. The fix touched two files only: the note and its hand-over. Nothing on `main`.

## Spot-check

All read on 3 Dec 2026, logged out, no account. One request per page, an honestly named generic client, robots.txt read first and obeyed, at least 6 seconds between requests to one host, certificate checks left on.

Sites:

| Row | Site | What I saw | Against the note |
| --- | --- | --- | --- |
| 5 | Alliance Francaise | Certificate is for another host name; stopped | Same: not checked from here |
| 8 | Sarit Centre | robots.txt: all but `/wp-admin/`; sitemap. Home page: "Sarit – Your City", Westlands, Nairobi. The "Terms & Conditions" link opens the privacy policy page | Same |
| 10 | Village Market | robots.txt not found (HTTP 404) | Same |
| 11 | Garden City Mall | robots.txt: HTTP 200, 0 bytes. Home page (one read; an empty file sets no rule): "Garden City Mall", Thika Rd, Nairobi, an email at this domain. The encyclopedia page for the mall lists this address | Same; the address is the mall's own |
| 13 | Westgate | robots.txt bars `/office/`, `/api/`, `/checkout/`, `/cinema/`, `/seat-plan`; sitemap. Terms page read in full. Film times are on `/movies/today-lineup`; each time links to `/seat-plan/...` | robots and terms same; film times wrong (finding 1) |
| 17 | Ticketsasa | robots.txt: allow all; sitemap. Home page: the only terms link opens `bookings.ticketsasa.com/terms-and-conditions` | Same |
| 19 | Quicket | Named groups only (I count 137; the note and round 1 say 138), no general group | Same in substance |
| 21 | The Junction | Readable from here. robots.txt: all but `/wp-admin/`; sitemap. Home page: "The Junction Mall", Kingara Rd, Nairobi, an email at this domain, and a "Terms of service" link (`/terms-of-service/`, not read) | The note says "not checked from here", true for the builder's server. The address is the mall's own |
| 22 | Kenya Cultural Centre | robots.txt: `/wp-admin/`, cart links, three shop upload folders; sitemap | Same |
| 23 | KenyaBuzz | robots.txt: allow all. Home page shows only its title without scripts | Same |
| 24 | Nairobi Now | robots.txt: admin, sign-in, sign-up and a few service paths barred; two sitemaps; the push-feed request. Newest post 25 Apr 2026 | Same; see finding 6 |

Licence, limit and [U] rows:

| Row | What I saw | Against the note |
| --- | --- | --- |
| Wikidata, Wikivoyage | Rules page: no hard speed limit on reads, requests in series, User-Agent with contact, `maxlag`, gzip. It also says Wikimedia sites are under API rate limits and links to the page with the numbers | Right as far as it goes; the numbers are missing (finding 2) |
| MET Norway | Terms revised 5 Nov 2026. Under 20 requests a second; User-Agent with app or domain name plus a company email or website; never repeat before Expires; If-Modified-Since; fake names barred; a human in authority must read and accept | Same (finding 5 for the extras) |
| Ticketmaster | 5,000 calls a day and 5 a second. Terms: licence not exclusive, ends on any breach; event content stored only "for reasonable periods in order to provide the service" | Same |
| C1, C2 | Viator's partner site: `Disallow: /` for all. GetYourGuide's partner site allows reading | Same; not fetched further |
| C4 | "Supported Country Codes": no Kenya; Ghana, Morocco and South Africa are listed | Same |
| C5a Groq | Free plan table: 30 requests a minute, 1,000 a day, 8,000 tokens a minute, 200,000 a day for its mid-size open models | Same |
| C5b OpenRouter | Free variants: 20 a minute; 50 a day, or 1,000 a day with at least 10 credits ever bought | Same |
| C5c Cloudflare | Last updated 18 Nov 2026. 10,000 Neurons a day free; USD 0.011 per 1,000 above that on the paid plan | Same |
| C5d Cerebras | "Is there a permanently free tier? No." USD 5 trial credit, verified payment method, ends after 30 days | Same |

## For the merge seat

- Tip reviewed: 332f1284 on `oracle/pex01`.
- **Fix first, then one targeted check.** One major, in two cells (row 13 and row C3). The rest are minors and lows.
- Until it is fixed, `pex19` must not take row 13 as written: its "yes" covers the film line-up and times, which the row says it does not.
- `pex33` may rely on the MET Norway row. `pex46` should take the Wikimedia limits from finding 2, not from the rows.
- Tests: see below.

## Tests

Run on this branch, whose note is the same as at 332f1284.

- `timeout 900 python3 ops/tools/opscheck.py validate`: pass. Output: `OK: 8 data files checked, 0 problem(s)`.
- `grep -c '^|' knowledge/research/2026-12-explore-source-facts.md`: 46, as the note states.
- No `pnpm` check, database test or GitHub Action was run.

## Not checked

- Row 5 (Alliance Francaise): certificate error from this network; not worked round.
- Rows 4, 7 and 25 (Kenya Wildlife Service, British Council Kenya, Nairobi City County): not tried again.
- Rows 1, 2, 3, 6, 9, 12, 14, 15, 16, 18 and 20: not re-read; the diff did not change their facts, or round 1 confirmed them.
- The Junction's terms page, Sarit's privacy policy text, Westgate's privacy and cookie policies, and whether any site's terms page exists beyond its home page links.
- The Overpass row (not in the diff), the two licence pages of Wikidata and Wikivoyage, the MET Norway licence page, and the Eventbrite pages (the note says they could not be read).
- The search results behind C1, C2 and C3.
- The data-use terms of the model hosts; Google's page (C5e).
- How the fix session fetched (client name, waits): the note cannot show it.

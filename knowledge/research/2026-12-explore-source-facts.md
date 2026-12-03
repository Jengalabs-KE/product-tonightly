# Source facts: licences, limits and Nairobi sites (pex01)

Checked on 3 Dec 2026, logged out, with plain page reads. No account, sign-up or key was used. Facts and links only. Fixed after review round 1 on the same day: every changed row was read again.

How pages were read: robots.txt first, one request per page, a client that gives its own honest name, more than 5 seconds between requests to one host, redirects followed. No certificate check was switched off and no security check was passed round.

Rule used for the verdict:

- **yes**: robots.txt allows it, and the terms were read and do not bar it.
- **no**: robots.txt or the terms bar it.
- **ask the founder**: robots.txt allows it but the terms could not be read; or the site has no robots.txt, or an empty one (the web standard reads both as "no rules", but nothing more was fetched there); or the site was "not checked from here" (a certificate error, a time-out or a security check on our server's network); or the source needs an account or is a business call.
- A split verdict names each part.

"Not checked from here" is never a "no": the founder, or a session on another network, can open the address in a browser.

Tables in this note: A has 6 source rows, B has 25, C has 9. With headers and separators that is 46 table lines.

## A. Licences and limits

| Source | Address | Date | Licence | Limit | Verdict |
| --- | --- | --- | --- | --- | --- |
| Wikidata | https://www.wikidata.org/wiki/Wikidata:Licensing and https://www.mediawiki.org/wiki/API:Etiquette | 2026-12-03 | Structured data is CC0 (public domain). Text in other pages is CC BY-SA 4.0 | API rules page read: no fixed number for reads. Send requests one after another, not in parallel. Send a User-Agent that names the client and gives contact details, or the address may be blocked without notice. Use `maxlag` for work nobody is waiting on. Use gzip | yes, once the founder has chosen the contact detail for the User-Agent |
| Wikivoyage | https://en.wikivoyage.org/wiki/Wikivoyage:Copyleft and https://www.mediawiki.org/wiki/API:Etiquette | 2026-12-03 | Text is CC BY-SA 4.0: credit and share alike | The same API rules as Wikidata (both are Wikimedia sites) | yes, on the same condition; keep facts and a link and write our own line |
| Overpass API | https://wiki.openstreetmap.org/wiki/Overpass_API and https://dev.overpass-api.de/overpass-doc/en/preface/commons.html | 2026-12-03 | Data is OpenStreetMap (ODbL, credit shown); server code is AGPL v3 | Main server: about 10,000 requests and 1 GB a day per user, fair-use slots. Some mirrors: no limit, or 4 parallel queries per IP | yes, polite use; ask the founder before heavy load |
| MET Norway forecast API | https://api.met.no/doc/TermsOfService and https://api.met.no/doc/License | 2026-12-03 | NLOD 2.0 and CC BY 4.0: credit and licence link required | Terms page read. Under 20 requests a second in total for the whole application. Every request must carry an identifying User-Agent, and it should also hold a company email address or a link to the company website where contact details are; fake or random names are barred. Do not repeat a request before the Expires header; use If-Modified-Since. The terms must be read, understood and accepted by a human in authority before the service is used | yes, once the founder has read and accepted the terms and has chosen the company contact for the User-Agent |
| Ticketmaster Discovery API | https://developer.ticketmaster.com/products-and-docs/apis/discovery-api/v2/ ; terms: https://developer.ticketmaster.com/support/terms-of-use/ | 2026-12-03 | Terms page read in part: a licence that is not exclusive and ends on any breach; the site's own terms of use also apply; event content may be cached or stored only "for reasonable periods in order to provide the service" | Default 5,000 calls a day and 5 a second. A key needs a sign-up. No Kenya coverage (row C4) | ask the founder (needs an account; of little use for Kenya) |
| Eventbrite API | https://www.eventbrite.com/platform/api ; limits: https://www.eventbrite.com/platform/docs/rate-limits ; terms: https://www.eventbrite.com/help/en-us/articles/833731/eventbrite-api-terms-of-use/ | 2026-12-03 | Terms could not be read: the terms address moves to the support site, which refused our reader (HTTP 403) | Not confirmed: the limits page shows its text only with scripts and could not be read. The earlier figure of 2,000 calls an hour is not on any page we could read. Event search is closed to outside apps (the round 1 review saw: shut on 12 Dec 2019); only an organiser's own events | ask the founder (needs an account) |

## B. Nairobi sites (robots.txt and terms)

The plan names few sites, and the sources file on main has no theatres, museums, malls or cinemas. The rest were chosen by type. The list of 25 is still for the founder to agree (see "Left for the founder").

In round 1, rows 5, 8, 10, 11, 13, 21, 22, 23 and 24 pointed at addresses that do not exist or belong to someone else. Each now points at the organisation's own address, with the proof in the hand-over. Rows 23 and 24 were a museum that row 3 already covers and a body that does not exist; they are now two listing guides, proposed, for the founder to confirm.

| # | Site | Address | Date | robots.txt | Terms | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | KICC | https://kicc.co.ke | 2026-12-03 | Allows all except /wp-admin/; sitemap listed | Could not be read (no terms page found) | ask the founder |
| 2 | Luma Nairobi | https://luma.com/nairobi | 2026-12-03 | Only Googlebot is limited (/social-share, /in/, /company/, /session-*); others open; sitemap listed | Read (https://luma.com/terms): no use of site content without express written permission, "except ... through our publicly supported interfaces"; and the service must not be reached by any other means | split: no for page reads; ask the founder for the public calendar feed (he decides if the feed is a "publicly supported interface") |
| 3 | National Museums of Kenya (runs the Karen Blixen Museum too) | https://museums.or.ke | 2026-12-03 | Allows all except /wp-admin/; sitemap listed | Could not be read | ask the founder |
| 4 | Kenya Wildlife Service (parks) | https://kws.go.ke | 2026-12-03 | Not checked from here: the server's certificate could not be verified, and the check was not switched off | Not fetched | ask the founder (open it in a browser) |
| 5 | Alliance Francaise de Nairobi | https://www.alliancefrnairobi.org | 2026-12-03 | Not checked from here: the certificate the server sent is for another host name, with and without "www"; the check was not switched off | Not fetched | ask the founder (open it in a browser) |
| 6 | Goethe-Institut | https://www.goethe.de | 2026-12-03 | Pages are open. Barred for all: tracking-query URLs, PDFs with a query, /archiv/, /cgi-bin/, /services/, /suche/, /rest/, /myg/, /test/ and a few more folders. 19 named bots are barred from the whole site; a reader with its own name is not one of them | Could not be read | ask the founder |
| 7 | British Council Kenya | https://www.britishcouncil.co.ke | 2026-12-03 | Not checked from here: the request timed out (the round 1 review saw a broken answer, then a time-out) | Not fetched | ask the founder (open it in a browser) |
| 8 | Sarit Centre | https://sarityourcity.com | 2026-12-03 | Allows all except /wp-admin/; sitemap listed | Could not be read: the "Terms & Conditions" link opens the privacy policy (https://sarityourcity.com/privacy-policy-3/), which was read and has no rule on copying or automated reading | ask the founder |
| 9 | Two Rivers Mall | https://www.tworivers.co.ke | 2026-12-03 | Allow all; sitemaps listed | Could not be read | ask the founder |
| 10 | Village Market | https://villagemarket-kenya.com | 2026-12-03 | No robots.txt (HTTP 404; the not-found page is the mall's own) | Not fetched | ask the founder |
| 11 | Garden City Mall | https://www.shopgardencitymall.com | 2026-12-03 | Empty robots.txt (HTTP 200, 0 bytes). The older address gardencity-nairobi.com gave a broken secure connection: not checked from here | Not fetched | ask the founder (and confirm the address: see the hand-over) |
| 12 | The Hub Karen | https://www.thehubkaren.com | 2026-12-03 | Allow all; sitemap listed | Could not be read | ask the founder |
| 13 | Westgate Shopping Mall | https://westgate.co.ke | 2026-12-03 | Allows all except /office/, /api/, /checkout/, /cinema/ and /seat-plan; sitemap listed | Read (https://westgate.co.ke/terms-and-conditions): content is "for general information purposes only"; the owner keeps copyright; no clause bars copying or automated reading; breaking the site's security is barred | split: yes for facts and links from the open pages (store, event and /movies/ pages), film titles and times included (they are on /movies/today-lineup); no for the barred paths, among them the booking steps (/seat-plan, /checkout/, /cinema/), which the links on the times lead into |
| 14 | Yaya Centre | https://www.yaya-centre.com | 2026-12-03 | No robots.txt (HTTP 404, a plain not-found answer) | Not fetched | ask the founder |
| 15 | Anga Cinemas | https://cinema.angacinemas.com (www.angacinemas.com moves here) | 2026-12-03 | No robots.txt (HTTP 404 on this host; the round 1 review saw the same on both hosts) | Not fetched | ask the founder |
| 16 | Century Cinemax | https://centurycinemax.co.ke | 2026-12-03 | Allow all; sitemap listed | Could not be read | ask the founder |
| 17 | Ticketsasa | https://www.ticketsasa.com | 2026-12-03 | Allow all; sitemap listed | Only the flight-booking terms were found: the events site's "Terms & Conditions" link opens https://bookings.ticketsasa.com/terms-and-conditions, headed "Ticketsasa Flights Terms and Conditions", which covers flight bookings only. Terms for the events site could not be read | ask the founder (decision D1; a partner feed is better) |
| 18 | Mookh | https://mookh.com | 2026-12-03 | Allows /; bars /api/, /auth/, /dashboard/, /my-tickets/, /checkout/, /pay/, /ticket/, /embed/, /event/embed/, /match-schedule/ and other account paths; sitemap listed | Read (https://mookh.com/legal/terms/): "You may not copy, modify, distribute, or create derivative works from the Services without our prior written consent" | no, unless Mookh gives written consent (decision D1) |
| 19 | Quicket Kenya | https://www.quicket.co.ke | 2026-12-03 | No rule for us: 138 named bots are each barred from everything and there is no general group. The named list bars `Python-urllib`, `httplib` and `wget`, so our reader must keep its own honest name and never send a library's default name | Could not be read | ask the founder (decision D1) |
| 20 | Hustlesasa | https://hustlesasa.com | 2026-12-03 | Empty robots.txt (HTTP 200, 0 bytes) | Not fetched | ask the founder |
| 21 | The Junction Mall | https://www.thejunction.co.ke | 2026-12-03 | Not checked from here: the site answers our server with a "Security Verification" page (HTTP 401), with and without "www"; it was not passed round | Not fetched | ask the founder (open it in a browser) |
| 22 | Kenya National Theatre (run by the Kenya Cultural Centre) | https://www.kenyaculturalcentre.go.ke | 2026-12-03 | Allows all except /wp-admin/, cart links and three shop upload folders; sitemap listed. The home page lists a news feed at /feed/ | Could not be read (no terms link on the home page) | ask the founder |
| 23 | KenyaBuzz (listing guide; proposed, for the founder to confirm) | https://www.kenyabuzz.com | 2026-12-03 | Allow all. The sitemap it lists was not found (HTTP 404) | Could not be read (the home page shows its text only with scripts; no terms link in the page source) | ask the founder |
| 24 | Nairobi Now (listing guide; proposed, for the founder to confirm) | https://nairobinow.wordpress.com | 2026-12-03 | Allows all except the admin, sign-in and sign-up paths; two sitemaps listed. The host asks regular crawlers to use its push feed instead | No terms page of its own. The About page (https://nairobinow.wordpress.com/about/) was read: a copyright line only. The blog host's own terms were not read | ask the founder |
| 25 | Nairobi City County (city parks) | https://nairobi.go.ke | 2026-12-03 | Not checked from here: the request timed out, as in round 1, with and without "www" | Not fetched | ask the founder (open it in a browser) |

Result for the build: one site row holds a "yes", and only in part (row 13, open pages). No reader should be switched on from this note without the founder's word.

## C. Open [U] marks and free model tiers

Each row answers one [U] mark of the plan (section 2c, 2e) or decision D3 option (c). Model hosts are named here because the facts are theirs.

| # | Mark | Address | Date | What was found | Verdict |
| --- | --- | --- | --- | --- | --- |
| C1 | 2c: experience marketplaces offer affiliate partner APIs | https://partner.getyourguide.com/ ; https://partnerresources.viator.com/ | 2026-12-03 | Could not be read on the providers' own pages. Viator's partner site bars all readers in robots.txt, so it was not fetched. GetYourGuide's partner page shows its text only with scripts: only its title was read ("Travel Affiliate Program"). By web search only, not read by us: Viator's partner pages say an affiliate account gets basic API access at once, and fuller access and booking on request | ask the founder (needs an account; he can read both pages in a browser) |
| C2 | 2c: free to join, paid by commission | The same two addresses | 2026-12-03 | Could not be read on the providers' own pages, for the same reasons. By web search only, not read by us: Viator's partner pages say sign-up costs nothing and quote 8% commission; outside directories say GetYourGuide is free to join with a base rate between 5% and 8% | ask the founder (needs an account) |
| C3 | 2c: cinema times and match screenings: no free lawful feed found for Kenya | https://westgate.co.ke/robots.txt ; rows 13, 15 and 16 | 2026-12-03 | No feed found. We saw none on the Nairobi cinema pages we read. One cinema's times, at Westgate, are on a page (/movies/today-lineup) that robots.txt allows and whose terms do not bar reading (row 13). Century Cinemax allows reading but its terms could not be read. Anga has no robots.txt. A web search found one paid world showtimes service (Kenya coverage not confirmed) and one small outside listing of Kenyan film times whose source and rights are unknown; neither was read. No feed of match screenings was found. A search is not proof that none exists | split: yes for Westgate's film titles and times, facts and links only, from its /movies/ pages (row 13); ask the founder about a feed and the other cinemas (ask the cinemas, or wait for venue claims) |
| C4 | 2e: Ticketmaster has no Kenya coverage | https://developer.ticketmaster.com/products-and-docs/apis/discovery-api/v2/ | 2026-12-03 | Confirmed. The page's list "Supported Country Codes" was read: Kenya (KE) is not in it. South Africa (ZA) is | no for Kenya events |
| C5a | D3 (c): a free tier at a model host: Groq | https://console.groq.com/docs/rate-limits | 2026-12-03 | Free plan, account and key needed. For its mid-size open models: 30 requests a minute, 1,000 requests a day, 8,000 tokens a minute, 200,000 tokens a day. Our estimate: about 50 to 100 pages a day. The data-use terms were not read | ask the founder (he creates the account and reads the data terms first) |
| C5b | D3 (c): OpenRouter | https://openrouter.ai/docs/api-reference/limits | 2026-12-03 | Free model variants (names ending ":free"), account and key needed: 20 requests a minute; 50 requests a day, or 1,000 a day once 10 credits have ever been bought. The data-use terms were not read, and each free model is served by another company | ask the founder |
| C5c | D3 (c): Cloudflare Workers AI | https://developers.cloudflare.com/workers-ai/platform/pricing/ | 2026-12-03 | Page last updated 18 Nov 2026. 10,000 "Neurons" a day at no charge on the free plan, account needed; above that, USD 0.011 per 1,000 Neurons on the paid plan. The data-use terms were not read | ask the founder |
| C5d | D3 (c): Cerebras | https://inference-docs.cerebras.ai/support/rate-limits | 2026-12-03 | No free tier: the page says there is no permanently free tier, only USD 5 of trial credit that needs a verified payment method and ends after 30 days | no |
| C5e | D3 (c): Google Gemini API | not read | 2026-12-03 | Could not be read: our rules bar fetching Google pages | ask the founder |

What D3 (c) says, checked: "free" holds at three hosts, within the limits above. "You must create the account" holds at each. "Only public page text is sent" is our own rule for what we send, not a promise by any host; what a host may do with the text is in its data terms, which were not read.

## Left for the founder

- The list of 25 sites: agree the names. Rows 23 and 24 are proposals. A second theatre is still missing. Row 6 is the world site of the Goethe-Institut, not its Nairobi pages.
- Every "ask the founder (open it in a browser)" row: rows 4, 5, 7, 21 and 25.
- Film times (rows 13 and C3): do you want cinemas asked before their film times are read? By the rule above Westgate's are a "yes"; no reader is to be switched on without your word.
- Row 11: two addresses are in use for Garden City Mall in outside sources; confirm which is the mall's.
- The User-Agent contact detail for the Wikimedia and MET Norway rows. No address of ours is in this note or in any request made for it.

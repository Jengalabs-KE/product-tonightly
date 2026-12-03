# Source facts: licences, limits and Nairobi sites (pex01)

Checked on 3 Dec 2026, logged out, with plain page reads. No account, sign-up or key was used. Facts and links only.

Rule used for the verdict: **yes** only if robots.txt allows and the terms were read and do not bar it. **no** if robots.txt or the terms bar it, or robots.txt could not be read. **ask the founder** if robots.txt allows but the terms could not be read, or the call is a business one.

## A. Licences and limits

| Source | Address | Date | Licence | Limit | Verdict |
| --- | --- | --- | --- | --- | --- |
| Wikidata | https://www.wikidata.org/wiki/Wikidata:Licensing | 2026-12-03 | Structured data is CC0 (public domain). Text in other pages is CC BY-SA 4.0 | None stated here; follow API etiquette | yes |
| Wikivoyage | https://en.wikivoyage.org/wiki/Wikivoyage:Copyleft | 2026-12-03 | Text is CC BY-SA 4.0: credit and share alike | None stated here | yes, keep facts and a link and write our own line |
| Overpass API | https://wiki.openstreetmap.org/wiki/Overpass_API and https://dev.overpass-api.de/overpass-doc/en/preface/commons.html | 2026-12-03 | Data is OpenStreetMap (ODbL, credit shown); server code is AGPL v3 | Main server: about 10,000 requests and 1 GB a day per user, fair-use slots. Some mirrors: no limit, or 4 parallel queries per IP | yes, polite use; ask the founder before heavy load |
| MET Norway forecast API | https://api.met.no/doc/TermsOfService and https://api.met.no/doc/License | 2026-12-03 | NLOD 2.0 and CC BY 4.0: credit and licence link required | Under 20 requests a second in total; send an identifying User-Agent; do not repeat before the Expires header; use If-Modified-Since | yes |
| Ticketmaster Discovery API | https://developer.ticketmaster.com/products-and-docs/apis/getting-started/ | 2026-12-03 | Licensed uses and restrictions apply under its terms (not read in full) | Default 5,000 calls a day and 5 a second. A key needs a sign-up | ask the founder (needs an account) |
| Eventbrite API | https://www.eventbrite.com/platform/api | 2026-12-03 | Platform terms (not read in full) | Default 2,000 calls an hour per token. Event search is marked deprecated; only an organiser's own events | ask the founder (needs an account) |
| Free model tiers | n/a | 2026-12-03 | Not checked: naming model vendors is barred for this part | n/a | ask the founder |

## B. Nairobi sites (robots.txt and terms)

The pack names few sites, and the sources file on main has no theatres, museums, malls or cinemas. The rest were chosen by type. "Could not be read" means the address gave no answer or no page; nothing more was fetched there.

| # | Site | Address | Date | robots.txt | Terms | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | KICC | https://kicc.co.ke | 2026-12-03 | Allows all except /wp-admin/; sitemap listed | Could not be read (no terms page found) | ask the founder |
| 2 | Luma Nairobi | https://luma.com/nairobi | 2026-12-03 | Only Googlebot is limited (/in/, /company/, /session-*); others open; sitemap listed | Read: bars use of site content without express written permission | ask the founder (use the calendar feed, not page reads) |
| 3 | National Museums of Kenya | https://museums.or.ke | 2026-12-03 | Allows all except /wp-admin/; sitemap listed | Could not be read | ask the founder |
| 4 | Kenya Wildlife Service (parks) | https://kws.go.ke | 2026-12-03 | Could not be read (redirect, no file) | Could not be read | no |
| 5 | Alliance Francaise Nairobi | https://www.alliancefrancaise.or.ke | 2026-12-03 | Could not be read (no answer) | Could not be read | no |
| 6 | Goethe-Institut | https://www.goethe.de | 2026-12-03 | Blocks only tracking-query URLs and some PDFs; pages open | Could not be read | ask the founder |
| 7 | British Council Kenya | https://www.britishcouncil.co.ke | 2026-12-03 | Could not be read (redirect only) | Could not be read | no |
| 8 | Sarit Centre | https://www.sarit-centre.com | 2026-12-03 | Could not be read (no answer) | Could not be read | no |
| 9 | Two Rivers Mall | https://www.tworivers.co.ke | 2026-12-03 | Allow all; sitemaps listed | Could not be read | ask the founder |
| 10 | Village Market | https://thevillagemarket.co.ke | 2026-12-03 | Could not be read (no answer) | Could not be read | no |
| 11 | Garden City Mall | https://www.gardencitymall.co.ke | 2026-12-03 | Could not be read (returns a web page, not a file) | Read: no copy or scrape clause found | no (robots.txt unreadable) |
| 12 | The Hub Karen | https://www.thehubkaren.com | 2026-12-03 | Allow all; sitemap listed | Could not be read | ask the founder |
| 13 | Westgate Mall | https://www.westgatemall.co.ke | 2026-12-03 | Could not be read (no answer) | Could not be read | no |
| 14 | Yaya Centre | https://www.yaya-centre.com | 2026-12-03 | Could not be read (returns a web page, not a file) | Could not be read | no |
| 15 | Anga Cinemas | https://www.angacinemas.com | 2026-12-03 | Could not be read (not found) | Could not be read | no |
| 16 | Century Cinemax | https://centurycinemax.co.ke | 2026-12-03 | Allow all; sitemap listed | Could not be read | ask the founder |
| 17 | Ticketsasa | https://ticketsasa.com | 2026-12-03 | Allow all; sitemap listed | Read (bookings.ticketsasa.com/terms-and-conditions): no copy or scrape clause found | ask the founder (partner feed is better) |
| 18 | Mookh | https://mookh.com | 2026-12-03 | Allow /, bars account and ticket paths | Read: bars copying or derivative works without prior written consent | no |
| 19 | Quicket Kenya | https://www.quicket.co.ke | 2026-12-03 | Blocks 138 named bots from everything; no general group seen | Could not be read | no |
| 20 | Hustlesasa | https://hustlesasa.com | 2026-12-03 | Empty file: could not be read | Not fetched | no |
| 21 | Junction Mall | https://www.junctionmall.co.ke | 2026-12-03 | Could not be read (no answer) | Could not be read | no |
| 22 | Kenya National Theatre | https://nairobinationaltheatre.org | 2026-12-03 | Could not be read (no answer; address may be wrong) | Could not be read | no |
| 23 | Karen Blixen Museum | https://karenblixen.museum.go.ke | 2026-12-03 | Could not be read (no answer; address may be wrong) | Could not be read | no |
| 24 | Nairobi City Parks | https://www.nairobicityparks.co.ke | 2026-12-03 | Could not be read (no answer; address may be wrong) | Could not be read | no |
| 25 | Nairobi City County | https://www.nairobi.go.ke | 2026-12-03 | Could not be read (no answer) | Could not be read | no |

# Review: pex01, round 1 (Explore source facts note)

Reviewed: `origin/oracle/pex01-check-mac` at d3b01db1 (the tip did not move). Reviewer ran as fable, high. Report only; nothing in the work was changed.

The note is `knowledge/research/2026-12-explore-source-facts.md`. Row n of the site table is line 24 + n.

```
Round: 1
Findings: 12
Blockers: 0
Majors: 6
1. [major] knowledge/research/2026-12-explore-source-facts.md:29 Rows 5, 8, 10, 13, 21, 22, 23 and 24 record "no" for addresses that do not exist: all eight domains are unregistered (DNS says no such domain). The real site was never asked, so "no" is a wrong result for the organisation. Fix: find each organisation's own address (candidates under Spot-check), re-check robots.txt and terms there, and drop rows 23 and 24 or point them at a real site.
2. [major] knowledge/research/2026-12-explore-source-facts.md:35 Row 11 is not Garden City Mall. The address is a betting site; its robots address redirects to that site's home page, and the "terms read" are the betting site's. The note also says nothing more is fetched where robots.txt could not be read, yet terms were fetched here. Fix: remove the terms text, find the mall's own address and re-check.
3. [major] knowledge/research/2026-12-explore-source-facts.md:41 Row 17 says Ticketsasa's terms were read and hold no copy or scrape clause. The page read is "Ticketsasa Flights Terms and Conditions": it covers flight bookings only, not the events pages. A reader would take the events site as cleared, against decision D1 and the record on main (`services/discovery/src/discovery/sites.py`: terms not readable). Fix: say "only the flight-booking terms were found; terms for the events site could not be read"; keep "ask the founder".
4. [major] knowledge/research/2026-12-explore-source-facts.md:17 Four of the six [U] marks in section 2 have no row: affiliate partner APIs for experiences, "free to join, paid by commission", cinema times and match screenings, and Ticketmaster's Kenya coverage. "Free model tiers" (decision D3 option c) was not checked at all. Fix: add one row for each, with the provider's page and date; allow the note to name model hosts (see [U] marks).
5. [major] knowledge/research/2026-12-explore-source-facts.md:14 MET Norway is marked a plain "yes", but its terms page says the terms must be read, understood and accepted by a human in authority before use, and that the User-Agent should carry a company email or website for contact. Row `pex33` relies on this row. Fix: verdict "yes, once the founder has read and accepted the terms"; add the contact rule to the limits.
6. [major] knowledge/research/2026-12-explore-source-facts.md:43 Row 19 (Quicket) is "no", but its robots.txt has no rule for us: 138 named bots are barred and there is no general group. By the note's own rule this is "ask the founder" (terms not read). The "no" contradicts decision D1 and the record on main. Fix: verdict "ask the founder"; note that the named list bars `Python-urllib`, `httplib` and `wget`, so our reader must keep its own name.
7. [minor] knowledge/research/2026-12-explore-source-facts.md:38 A missing or empty robots.txt is treated as "could not be read" and so "no": rows 14 and 15 (the file is not found, HTTP 404) and row 20 (a readable, empty file). The web standard and our own fetcher (`services/discovery/src/discovery/fetch.py`) treat both as "no rules". Rows 4 and 7 stop at a redirect, which our fetcher follows. Fix: record "no robots.txt" or "empty robots.txt" as its own result with verdict "ask the founder", and follow redirects.
8. [minor] knowledge/research/2026-12-explore-source-facts.md:26 Row 2 (Luma) says the terms bar use of site content, which by the note's rule is "no", but the verdict is "ask the founder". The terms cell also leaves out the exception that decides it: use "through our publicly supported interfaces" is allowed. Fix: split the verdict: "no" for page reads, "ask the founder" for the public calendar feed, and name the exception.
9. [minor] knowledge/research/2026-12-explore-source-facts.md:21 The 25 sites are not a named list and do not cover the types in the goal: no listing guide, one theatre (at a wrong address), and row 24 is not an organisation. Row 23 is a museum of the body in row 3. Row 15 lives on `cinema.angacinemas.com`, row 6 uses the global site, not the Nairobi pages. Fix: agree the 25 names with the plan owner first; add at least two listing guides and a second theatre.
10. [minor] knowledge/research/2026-12-explore-source-facts.md:26 Rows 2, 11 and 18 say terms were read but give no address for the terms page; so do the Ticketmaster and Eventbrite rows. Nobody can re-check them. Fix: add the terms page address to every row that says "read" or "not read in full".
11. [minor] knowledge/research/2026-12-explore-source-facts.md:11 The Wikidata and Wikivoyage rows give no limit ("none stated here") and are "yes" on the licence page alone; the API rules were not read, and `pex46` relies on them. The Eventbrite limit of 2,000 calls an hour is not on the address the row cites. Fix: read and cite the Wikimedia API rules and the Eventbrite rate-limit page.
12. [low] knowledge/research/2026-12-explore-source-facts.md:30 Row 6 (Goethe) leaves out that robots.txt also bars `/archiv/`, `/services/`, `/suche/`, `/rest/` and 19 named bots. Row 14 says "returns a web page"; it is a plain not-found answer. Fix: correct both cells.
Tests: pass
Verdict: fix needed
```

## Was round 1 earned (decision 144 (6))

- Definition of done with a test per case: present in the builder's brief, but thin. The tests count rows and grep names. None checks that an address is the organisation's own, or that every [U] mark is covered. This is how findings 1 and 4 got through.
- Builder's check output: present (`grep -c '^|'` = 36; I got 36 too. The diff holds the note, +49, and the hand-over).
- Self-check with known limits: present and honest about the guessed addresses, the unread terms and the model tiers. One line is wrong: "Every [U] item has a row" is true only for the seven names its brief listed, not for the plan's marks.

## [U] marks

Section 2 of the plan has six [U] marks. Section 6 has one more, which the plan row also names.

| # | Where | The claim marked [U] | In the note | Judged |
| --- | --- | --- | --- | --- |
| 1 | 2a | Wikidata is CC0 | Section A, Wikidata row | Answered and right: structured data is CC0, other text is CC BY-SA 4.0 |
| 2 | 2a | Wikivoyage is CC BY-SA | Section A, Wikivoyage row | Answered and right: CC BY-SA 4.0. "Keep facts and a link, write our own line" is the right handling of share-alike |
| 3 | 2c | Experience marketplaces: affiliate partner APIs | missing | Not answered |
| 4 | 2c | Experience marketplaces: free to join, paid by commission | missing | Not answered |
| 5 | 2c | Cinema times, match screenings: no free lawful feed found for Kenya ("`pex01` checks") | missing | Not answered. Rows 15 and 16 check two cinema sites, not whether a feed exists |
| 6 | 2e | Ticketmaster has no Kenya coverage | missing | Not answered. The hand-over says it was not re-checked |
| 7 | 6, D3 (c) | A free tier at a model host: free, account needed, only public page text is sent | Row "Free model tiers": not checked | Not answered |

The plan row also asks for limits of Overpass, MET Norway, Ticketmaster and Eventbrite. These have rows (see findings 5 and 11).

**Free model tiers.** The builder skipped this because its brief said never to name an AI vendor in a file. That line was wider than decision 146, which bars naming the assistant that does our work in commits, comments, branch names and product screens. Research on main already names model hosts (for example `knowledge/research/2026-11-30-open-model-bake-off.md` and `plan/10-cheap-discovery-plan.md`). So the builder followed its brief, the brief was wrong, and the gap is real. The fix brief should say that model hosts may be named in this note, and should paste the D3 row, which the builder never saw.

## Spot-check

All read on 3 Dec 2026, logged out, no account. One request per page, an honestly named client, more than 5 seconds between requests to one host. DNS look-ups are not page reads.

Sites (robots.txt unless said):

| Row | Site | What I saw | Against the note |
| --- | --- | --- | --- |
| 1 | KICC | Allows all but `/wp-admin/`; sitemap | Same |
| 2 | Luma | Only Googlebot limited; sitemap. Terms at `https://luma.com/terms`: no use of site content without express written permission, except through publicly supported interfaces | robots same; terms right but incomplete (finding 8) |
| 3 | National Museums of Kenya | Allows all but `/wp-admin/`; sitemap | Same |
| 4 | Kenya Wildlife Service | The server's certificate could not be verified here; stopped | Not confirmed |
| 5 | Alliance Francaise | `alliancefrancaise.or.ke`: no such domain | Wrong address (finding 1) |
| 6 | Goethe-Institut | Pages open; several folders and 19 named bots barred | Roughly the same (finding 12) |
| 7 | British Council Kenya | A broken answer, then a time-out; stopped after two tries | Not confirmed |
| 8 | Sarit Centre | `sarit-centre.com`: no such domain | Wrong address (finding 1) |
| 9 | Two Rivers | Allow all; six sitemaps | Same |
| 10 | Village Market | `thevillagemarket.co.ke`: no such domain | Wrong address (finding 1) |
| 11 | Garden City Mall | `gardencitymall.co.ke` is a betting site; the robots address redirects to its home page | Wrong site (finding 2) |
| 12 | The Hub Karen | Allow all; sitemap | Same |
| 13 | Westgate | `westgatemall.co.ke`: no such domain | Wrong address (finding 1) |
| 14 | Yaya Centre | Real site. robots.txt is not found (404) | "No" should be "no robots.txt" (finding 7) |
| 15 | Anga Cinemas | Home page redirects to `cinema.angacinemas.com`; robots.txt is not found (404) on both hosts | Same fact; verdict differs (finding 7) |
| 16 | Century Cinemax | Allow all; sitemap | Same |
| 17 | Ticketsasa | Allow all; sitemap. The terms page is the flights terms | robots same; terms wrong (finding 3) |
| 18 | Mookh | Allow `/`, bars account, ticket, checkout, API and embed paths | Same. Terms not re-read; main's record agrees |
| 19 | Quicket | 138 named groups, each "Disallow: /"; no general group | Fact same; verdict wrong (finding 6) |
| 20 | Hustlesasa | HTTP 200, plain text, 0 bytes | An empty file, not an unreadable one (finding 7). On 30 Nov main recorded an app page here, so the site changed |
| 21 | Junction Mall | `junctionmall.co.ke`: no such domain | Wrong address (finding 1) |
| 22 | Kenya National Theatre | `nairobinationaltheatre.org`: no such domain | Wrong address (finding 1) |
| 23 | Karen Blixen Museum | `karenblixen.museum.go.ke`: no such host | Wrong address (finding 1) |
| 24 | Nairobi City Parks | `nairobicityparks.co.ke`: no such domain | Wrong address (finding 1) |
| 25 | Nairobi City County | Timed out on `www.nairobi.go.ke` and `nairobi.go.ke` | Same: no answer |

Candidate real addresses, from a web search. Each resolves in DNS today. I did not read them, so the fix part must check each one:

| Row | Organisation | Candidate |
| --- | --- | --- |
| 5 | Alliance Francaise de Nairobi | `alliancefrnairobi.org` |
| 8 | Sarit Centre | `sarityourcity.com` or `saritcentre.com` (sources disagree) |
| 10 | Village Market | `villagemarket-kenya.com` |
| 11 | Garden City Mall | `gardencity-nairobi.com` or `shopgardencitymall.com` (sources disagree) |
| 13 | Westgate | `westgate.co.ke` |
| 21 | The Junction | `thejunction.co.ke` |
| 22 | Kenya National Theatre | `kenyaculturalcentre.go.ke` (the Kenya Cultural Centre runs the theatre) |
| 23 | Karen Blixen Museum | A museum of National Museums of Kenya: `museums.or.ke`, row 3 |
| 24 | Nairobi parks | No single body. The parks authority is row 4; city parks belong to row 25 |

Licence and limit rows:

| Source | What I saw | Against the note |
| --- | --- | --- |
| Wikidata | Structured data is released under CC0; text in other namespaces is CC BY-SA 4.0 | Same |
| Wikivoyage | All written contributions are CC BY-SA 4.0; credit and same licence on reuse | Same |
| Overpass | About 10,000 requests and 1 GB a day per user; slots; refusals come as HTTP 429 | Same |
| MET Norway (terms page) | Under 20 requests a second; identify with app or domain name, plus a company email or website; never repeat before Expires; use If-Modified-Since; CC BY 4.0 credit. New section: a human in authority must read and accept the terms | Numbers same; two conditions missing (finding 5) |
| Ticketmaster | 5,000 calls a day and 5 a second by default | Same |
| Eventbrite | Event search shut on 12 Dec 2019. The limit of 2,000 an hour is not on the cited page | Search fact same; limit not confirmed (finding 11) |

## For the merge seat

- Tip reviewed: d3b01db1 on `origin/oracle/pex01-check-mac`.
- `git merge-tree --write-tree origin/main origin/oracle/pex01-check-mac` is clean (tree c62be549). `origin/main` has moved from be34fb64 to 7cf1cff0; the merge is still clean.
- **Do not merge. Fix first.** Six majors. A fix part, then round 2.
- No site row says yes, so `pex19` has nothing it may switch on. Do not start `pex19` from this note. `pex33` should not treat the MET Norway row as a plain yes. `pex23` and `pex46` may rely on the two licence facts, not on any limit.
- Tests: `timeout 900 python3 ops/tools/opscheck.py validate` on the reviewed tip printed `OK: 8 data files checked, 0 problem(s)`.

## Not checked

- Kenya Wildlife Service robots.txt: certificate error from this server; I did not switch the check off.
- British Council Kenya robots.txt: a broken answer and a time-out; stopped.
- Nairobi City County: no answer on either host name.
- Eventbrite's 2,000 calls an hour: the rate-limit page needs scripts to show its text.
- MET Norway licence page (NLOD 2.0), the OpenStreetMap wiki page for Overpass (mirror limits, AGPL), and the terms of Ticketmaster and Eventbrite: not read.
- Mookh's terms: not re-read.
- Whether a terms page exists on the six reachable sites marked "could not be read" (rows 1, 3, 6, 9, 12, 16).
- The candidate real addresses: DNS only, no page read.
- The missing [U] marks themselves: this review reports them, it does not research them.
- How the builder fetched (client name, waits): the note cannot show it.

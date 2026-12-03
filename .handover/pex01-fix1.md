Status: finished
Model and effort I ran as: fable, medium
What I did: Fixed the 6 majors of review round 1 in the source facts note, and minors 7, 8, 10, 11 and 12.
Nine site rows now point at the organisation's own address; four [U] marks and free model tiers have rows (new section C).
A document only. Nothing was pushed (this session commits; the orchestrator reads the folder).
Files changed: knowledge/research/2026-12-explore-source-facts.md, .handover/pex01-fix1.md
Wiring files touched: none
Unchanged-copy commit: ff8533cb (the note as it is on origin/oracle/pex01-check-mac at d3b01db1). The fixes are one commit on top, c5586695: `git diff ff8533cb c5586695` shows them all. I did not commit after each group as the brief asked; the reads for all groups ran together, so the note was written once.

Findings:
1. fixed. Rows 5, 8, 10, 13, 21, 22 point at real, own addresses; rows 23 and 24 are replaced (table below).
2. fixed. Row 11 holds nothing from the betting site; it points at the mall's address and records an empty robots.txt.
3. fixed. Row 17 says only the flight-booking terms were found and the events terms could not be read; "ask the founder".
4. fixed. New section C: rows C1 to C4 for the four missing marks, rows C5a to C5e for free model tiers (table below).
5. fixed. MET Norway: verdict is conditional; the limits hold the contact rule and the "human in authority" rule.
6. fixed. Row 19 Quicket: "ask the founder"; the row names `Python-urllib`, `httplib` and `wget`.
7. fixed. "No robots.txt" (rows 10, 14, 15) and "empty robots.txt" (rows 11, 20) are their own results with "ask the founder". Redirects were followed. Rows 4, 5, 7, 21, 25 are "not checked from here", never "no". The verdict rule at the top says so.
8. fixed. Row 2 Luma: split verdict; the exception is quoted.
9. left for the founder, beyond rows 23 and 24 (two listing guides, proposed). Still open: agree the 25 names; a second theatre; Goethe's Nairobi pages. Row 15 now uses `cinema.angacinemas.com`. Listed in the note under "Left for the founder".
10. fixed. Rows 2, 8, 13, 17, 18, 24 and the Ticketmaster and Eventbrite rows name the terms page.
11. fixed in part. The Wikimedia API rules page was read and is cited in both rows. The Eventbrite limit page and API terms could not be read (scripts; HTTP 403), so the row says "not confirmed" and drops the 2,000 figure as a fact.
12. fixed. Row 6 names the barred folders and the 19 named bots; row 14 says "a plain not-found answer".

Changed addresses (Done when: row | old address | new address | proof):

| Row | Old address | New address | Proof |
| --- | --- | --- | --- |
| 5 Alliance Francaise | www.alliancefrancaise.or.ke | www.alliancefrnairobi.org | Not read (certificate error here). An EU delegation events calendar lists this address and an email at this domain for the Alliance on Loita Street. Outside proof only |
| 8 Sarit Centre | www.sarit-centre.com | sarityourcity.com | Home page read: title "Sarit – Your City", Westlands, Nairobi, contact email at saritcentre.com. `saritcentre.com` itself refused the connection |
| 10 Village Market | thevillagemarket.co.ke | villagemarket-kenya.com | Its not-found page carries the title "Village Market Gigiri Nairobi Kenya" |
| 11 Garden City Mall | www.gardencitymall.co.ke (a betting site) | www.shopgardencitymall.com | Not read (empty robots.txt, so nothing more fetched). The encyclopedia page for the mall lists this address as its website. Outside proof only; the host shares an IP address with a shop-builder platform. `gardencity-nairobi.com`, named by two older listings, gave a broken secure connection |
| 13 Westgate | www.westgatemall.co.ke | westgate.co.ke | Home page read: "Westgate Shopping Mall"; the terms define the mall on Mwanzi Road, Nairobi |
| 21 The Junction | www.junctionmall.co.ke | www.thejunction.co.ke | Not read (security check, HTTP 401). One outside travel listing gives this address and an email at this domain. Outside proof only |
| 22 Kenya National Theatre | nairobinationaltheatre.org | www.kenyaculturalcentre.go.ke | Home page read: "Kenya Cultural Centre", Harry Thuku Road, Nairobi; a government (.go.ke) address |
| 23 | karenblixen.museum.go.ke (Karen Blixen Museum) | www.kenyabuzz.com (KenyaBuzz, listing guide, proposed) | Home page read: title "KenyaBuzz". The museum is covered by row 3 |
| 24 | www.nairobicityparks.co.ke (no such body) | nairobinow.wordpress.com (Nairobi Now, listing guide, proposed) | Home page read: "Nairobi Now :: arts, culture and events". Parks are rows 4 and 25 |

[U] marks (Done when: mark | row):

| Mark | Row |
| --- | --- |
| 2a Wikidata is CC0 | A, Wikidata (as before, plus the API rules) |
| 2a Wikivoyage is CC BY-SA | A, Wikivoyage (as before, plus the API rules) |
| 2c affiliate partner APIs | C1: could not be read on the providers' own pages; search results only |
| 2c free to join, paid by commission | C2: could not be read on the providers' own pages; search results only |
| 2c cinema times, match screenings | C3: still none found; page and date given |
| 2e Ticketmaster has no Kenya coverage | C4: confirmed on Ticketmaster's country list |
| D3 (c) free model tiers | C5a Groq, C5b OpenRouter, C5c Cloudflare Workers AI (each with page and date), C5d Cerebras (no free tier), C5e Google Gemini (not read: our rules bar Google pages) |

Tests run and result:
- `python3 ops/tools/opscheck.py validate`: pass. Output: `OK: 8 data files checked, 0 problem(s)`
- `grep -c '^|' knowledge/research/2026-12-explore-source-facts.md`: pass. Output: `46`. That is A: 2 + 6 rows; B: 2 + 25 rows; C: 2 + 9 rows. The note states the same.
- `git diff --name-only origin/oracle/pex01 HEAD`: pass. Output:
  ```
  .handover/pex01-fix1.md
  knowledge/research/2026-12-explore-source-facts.md
  ```
- `grep -n -i "claude" knowledge/research/2026-12-explore-source-facts.md`: pass, prints nothing.
- DNS look-up of every host in the address column of section B (3 Dec 2026, from this server): all 25 resolve.
  ```
  kicc.co.ke: resolves
  luma.com: resolves
  museums.or.ke: resolves
  kws.go.ke: resolves
  www.alliancefrnairobi.org: resolves
  www.goethe.de: resolves
  www.britishcouncil.co.ke: resolves
  sarityourcity.com: resolves
  www.tworivers.co.ke: resolves
  villagemarket-kenya.com: resolves
  www.shopgardencitymall.com: resolves
  www.thehubkaren.com: resolves
  westgate.co.ke: resolves
  www.yaya-centre.com: resolves
  cinema.angacinemas.com: resolves
  centurycinemax.co.ke: resolves
  www.ticketsasa.com: resolves
  mookh.com: resolves
  www.quicket.co.ke: resolves
  hustlesasa.com: resolves
  www.thejunction.co.ke: resolves
  www.kenyaculturalcentre.go.ke: resolves
  www.kenyabuzz.com: resolves
  nairobinow.wordpress.com: resolves
  nairobi.go.ke: resolves
  ```
- `grep -n "gardencitymall.co.ke" <note>`: prints nothing (no terms result, no mention at all).
- Row 17, pasted: `| 17 | Ticketsasa | https://www.ticketsasa.com | 2026-12-03 | Allow all; sitemap listed | Only the flight-booking terms were found: the events site's "Terms & Conditions" link opens https://bookings.ticketsasa.com/terms-and-conditions, headed "Ticketsasa Flights Terms and Conditions", which covers flight bookings only. Terms for the events site could not be read | ask the founder (decision D1; a partner feed is better) |`
- MET Norway verdict, pasted: `yes, once the founder has read and accepted the terms and has chosen the company contact for the User-Agent`. Its limits cell holds: "it should also hold a company email address or a link to the company website where contact details are".
- Row 19 verdict, pasted: `ask the founder (decision D1)`.

Self-check against the brief:
- No row records "no" for an address that does not exist: pass. All 25 hosts resolve. The only "no" in section B are row 18 (terms read), and the parts of rows 2 and 13 that terms or robots.txt bar.
- Every site row's address is the organisation's own, with proof for the changed ones: pass for rows 8, 10, 13, 22, 23, 24 (read on the site itself). Rows 5, 11 and 21 rest on outside proof only, because the sites could not be read from here; the note and the table above say so. A reviewer may hold this against the line.
- Row 11 holds nothing read from the betting site: pass.
- Ticketsasa's row does not say the events terms were read: pass.
- Each [U] mark and free model tiers has a row with page and date, or "could not be read": pass.
- MET Norway conditional with the contact rule; Quicket "ask the founder": pass.
- Every row has a yes, no, "ask the founder" or split verdict, and every "terms read" names the terms page: pass, checked row by row. A: 6 rows (3 conditional yes, 1 yes, 2 ask). B: 25 rows (21 ask, 1 no, 2 split, and row 13's split holds the only yes); terms pages are named in rows 2, 8, 13, 17, 18, 24. C: 9 rows (6 ask, 2 no, 1 ask for C5e).
- Checks pass and the hand-over says finished: pass. Not pushed, as this session's rules say.

Known limits:
- Rows 4, 5, 7, 21 and 25 could not be reached from this server (certificate, time-out, security check). They are "ask the founder", not checked.
- Rows 5, 11 and 21: the address is not proven on the site itself.
- C1 and C2 rest on web search results; neither provider's own page could be read by our reader.
- C3 cannot prove that no feed exists.
- Model hosts: limits were read; data-use terms were not. C5e was not read at all.
- Not re-read by me, kept from round 1: rows 1, 3, 9, 12, 16 (the review confirmed their robots.txt), the Overpass row, the two licence pages of Wikidata and Wikivoyage, the MET Norway licence page, and the Eventbrite "event search closed" fact (the review confirmed it).
- Whether a terms page exists on rows 1, 3, 9, 12, 16 and 22 was not searched beyond the home page.
- Row 13 is the only "yes" for a site, and only for open pages. I read its terms in full; a lawyer has not.
- The Ticketmaster terms were read in part (matching lines), not in full.

What is left or risky (for the founder):
- Agree the list of 25 sites; confirm or replace the two proposed listing guides (rows 23, 24); name a second theatre.
- Open rows 4, 5, 7, 21 and 25 in a browser, or have a session on another network read them.
- Confirm Garden City Mall's address (row 11).
- Read and accept MET Norway's terms, and choose the company contact for the User-Agent (also for the Wikimedia sites).
- D3 (c): if a free model tier is wanted, create the account and read the host's data terms first.
- Row 13: confirm that the "yes" for Westgate's open pages is wanted before any reader is switched on.

## Founder said
nothing

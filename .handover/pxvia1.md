# pxvia1: an event says where it comes from

Status: finished
Model and effort: opus, medium. Branch: `claude/product-tonightly-build-wbcr8c`, from origin/main 08a821019.
It was not there already: no field on the event, no line on either page.

## What changed

- **Contract** (`packages/contracts/src/places.ts`): `source: { name, url | null }`, optional, on the event card and so on the event. Left out when there is no credit. An older app does not know it and drops it; a newer app on an older server shows the page as before.
- **API** (`apps/api/src/modules/places/event-source.ts`, new; `routes.ts`): `GET /events/:id` and `GET /events` carry it. No database step was needed.
- **Website and phone**: one line, `via NAME`, under the label. It is a link when we hold an https link, plain words when we do not.
- The phone link is not counted: the tracking plan has no kind for it, and a new kind needs a database step.

## The rule for several sources

One source is named. The order:
1. a partner before the others;
2. then one with a link we can give;
3. then the more reliable one;
4. then the one that had the event first;
5. then the source's key, so the answer never changes between two reads.

Who can be named: a partner feed by its stored partner name; any other source only by the `credit` kept with its sighting. A reader's inner name is never shown.

Never named: a source that is paused or opted out; one whose page, feed or link is on an opt-out list by site or page; a name that is on one. Both opt-out lists are read. The next source then takes its place.

The link: https only, never a feed. **A partner's sighting holds only the address of the feed**, so the link is the event link the partner sent (the event's ticket link). If another partner or the venue sent one too, nobody can say whose it is: the name stands without a link.

## Changed words, for the owner

| Where | Before | Now, only when a source is named |
| --- | --- | --- |
| Both | (nothing) | via NAME |
| Website, for a screen reader | (nothing) | via NAME (opens in a new tab) |
| Phone, for a screen reader | (nothing) | via NAME, hint: Opens the event there |
| Website, Found | Found on a public page. Check details before you buy. | Check details before you buy. |
| Phone, Found | Found on a public page (the organiser's site, a ticket page or social post). | Check details before you buy. |
| Both, Verified | Listed by two sources, or checked by our team. | (line left out; the "Verified" label stays) |
| Phone | Source: ORGANISER | (line left out; "Organiser: NAME" stays under About) |

With no named source every word is as it was, "Source: ORGANISER" on the phone included.

## Tests

Closing runs. The website and the phone app ran alone, once each.

| What | Count |
| --- | --- |
| Whole website, with the size check | Test Files 233 passed (233), Tests 3119 passed (3119). First screens: 67 measured, 0 over 300.0 KB |
| Website, events pages (their own config) | Test Files 4 passed (4), Tests 25 passed (25) |
| Whole phone app | Test Files 195 passed (195), Tests 3091 passed, 2 skipped (3093) |
| API, 14 files on events and sources, on a local database | Test Files 14 passed (14), Tests 133 passed (133) |
| Contracts | Test Files 30 passed (30), Tests 378 passed (378) |
| Types and lint: contracts, api, web, mobile | clean |

- Red without the change: API 6 of 7, website 3 of 4, phone 5 of 6. The one left in each group checks that nothing changes when there is no credit (API: that an unnamed partner is not named), so it is green on main too.
- The rule's own tests: I took out 11 parts one at a time. 10 were red at once; the test for "first to have it" was too weak, was mended, and is red now.
- No older test was changed.

**Size**: event page 261.0 KB before and after with no credit; about 0.3 KB more (279 bytes) with a long name. Events list 215.7 KB, both times. Biggest page 299.8 KB, both times. The limit is not touched.

**Looked at** in a browser, both apps, 320 wide, light and dark, normal text and text at double size, with a 56-character name: the line wraps, nothing is cut, contrast 5.2 or better, the link is at least 44 high. The phone app was its web build, with the text doubled by hand; not on a real phone, and no real screen reader was used.

## Done when

- The line is there on both: yes.
- The rule for several sources and the counts are here: yes.
- Changed words are listed for the owner: yes.
- Pushed, and no test runs any more: yes. The local database and servers are stopped.

## Known limits

1. **Some partner events have a name and no link**, though the letters promise one: when the partner sends no event link, sends one that is not https, or when another date of the same series already holds the link. The reader would have to keep the partner's event link with the sighting (services/discovery, another piece). **Settle this before a letter is sent.**
2. If staff change an event's ticket link by hand, "via PARTNER" opens the changed link.
3. Two partners with the same event: only one is named.
4. The cards do not show the source. The feed, search and Trending answers do not carry it; only the events list and the event do.
5. An opt-out by social account does not match a partner's name. Switching the source off does.
6. At double text size the website is wider than 320 because of the bottom bar. It is the same without this line.

## Left

Nothing in this piece. Limit 1 is for the reader.

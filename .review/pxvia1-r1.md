# pxvia1: an event says where it comes from. Check, round 1

Reviewed commit: ac3ea67fe (branch `product-tonightly-build-wbcr8c`), against main at c54ae9121. It merges with that main with no conflict. The merge was made here only and not pushed. Main moved on by one commit during the check (467162255, database rights for the event collector); the work merges with that one too, but no test was run on it.
Reviewer: a fresh session that did not write the code. Made-up data only.

Blockers: 0
Majors: 1
Minors: 5 (2 of them low)

**Not yet.** Everything the work set out to show is there and the same on both apps. One rule is wrong: a partner's name can stand on a link that another source gave, so it opens another site. The fix is a few lines on the server and was tried.

## Findings

### 1. [major] "via PARTNER" can open another source's page

- **Where:** `apps/api/src/modules/places/event-source.ts:70`, and the comment at `:19-20`. New in this work; not on main.
- **What happens:** the link given for a partner is the event's own ticket link. The code takes it that the partner's link always wins there. It does not. When a partner's event joins a listing that is already there, the reader adds the partner's sighting and leaves the ticket link as it was (`services/discovery/src/discovery/writer.py`, `_publish_event`, the "attached" path). The page then says "via PARTNER", with the first source's link behind it. On the phone a screen reader also hears "Opens the event there".
- **Tried, with the real reader and writer on a local database:** a live event from a made-up ticket site, then a made-up partner's calendar feed with the same event and its own, different link. The answer was the partner's name with the ticket site's address.
- **Read in the code, not tried:** two more ways to the same result. An event a person approved, or staff edited, before the partner joined: the reader then updates only its status (`writer.py:873`). A partner's find that staff merge into a listing: the merge adds the sighting and leaves the link.
- **Known limit 2 of the hand-over** names only a link changed by staff by hand. This is wider, and needs nobody to do anything unusual.
- **Smallest fix (tried):** give the partner's link only when the partner is the event's only source, or when the link is on the same site as the partner's feed. Else the name stands without a link. With it, the case above gives the name and no link, and all 14 tests of the rule still pass, unchanged. Add a test for "a partner joins a listing another source made first": no test has that case now.
- **What it costs:** more partner events with a name and no link. The full answer is the one in the hand-over, limit 1: the reader keeps the partner's own event link with the sighting.

### 2. [minor] The opt-out check makes the list slow as opt-outs grow

- **Where:** `apps/api/src/modules/places/event-source.ts:100-109`. New in this work.
- **What happens:** every opt-out is worked out again for every link of every event. The events list asks for up to 100 events. Measured, with 100 partner events: 9 ms with no opt-outs, 255 ms with 50, about 1 second with 200, 4.9 seconds with 1,000. One event page: 13 ms with 200, 55 ms with 1,000.
- **Today:** no partner feed is on and the opt-out file is empty, so nobody feels it. The cards do not show the source, so the list pays for something nobody sees.
- **Smallest fix (tried):** work out each opt-out and each link once (`private.optout_url_key`), then compare the two with `private.optout_key_in_domain` and `private.optout_key_covers`. 200 opt-outs: 107 ms. 1,000: 498 ms. All 14 tests pass. Or leave the source out of the list until a card shows it.

### 3. [minor] A tap on the source is not counted, and the partner letters promise click totals

- **Where:** `apps/mobile/src/features/event/EventScreen.tsx:164-167`, and the link in the website's event page. The letters are in `ops/messages/partner-feeds/`, line 13 of each.
- **What happens:** the letters promise "via NAME" with a link, and totals of clicks. The hand-over says the phone does not count this link. The website does not either. A tap on the source is then missing from any total.
- **Fix:** a new kind of link in the tracking plan, before a letter is sent. It joins the open row "pex06 round 2, #4". Not tried.

### 4. [low] A few names that only work inside a network pass as links

- **Where:** `packages/contracts/src/listings.ts:93` (`webLink`). Main too: the ticket link uses the same rule.
- **What happens:** plain numbers, `localhost`, `.local` and `.internal` are refused. Names that end in `.lan`, `.corp`, `.home.arpa` or `.localdomain` are not. A source would have to send one.
- **Fix:** add those endings to the list. Not tried.

### 5. [low] A credit that is not text is shown as it is stored

- **Where:** `apps/api/src/modules/places/event-source.ts:92-94`. New in this work.
- **What happens:** a stored credit that is a list or an object shows as code, as in `via ["x"]`. No reader writes one today. Tried by hand.
- **Fix:** take the credit only when it is text (`jsonb_typeof(...) = 'string'`). Not tried.

### 6. [minor, known] Some partner events have a name and no link

The hand-over's limit 1, confirmed. The fix for finding 1 makes them more common. The letters promise a link on every event. Settle it before a letter is sent.

## 1. Every kind of source

Asked of the real server on a local database. The rows for two partners and for a link that is not https come from the rule's own tests.

| Source | What the event says | Is it so? |
| --- | --- | --- |
| A partner's feed, alone | via PARTNER, with the event link the partner sent | Yes. The feed's address is never shown |
| A partner's feed that joins an older listing | via PARTNER, with the older source's link | **No: finding 1** |
| A partner's feed with no link, or one that is not https | via PARTNER, no link | Yes |
| Two partners | One is named, no link | Yes, as far as it goes (known limit 3) |
| A public page or a ticket site we read | Nothing named; the old words "Found on a public page" | Yes. No credit is kept with these today |
| A source that keeps its credit (one event platform, off today) | via NAME, with the page we read | Yes |
| A venue's own claim | Nothing named | Yes |
| Staff | Nothing named | Yes |
| A person's entry | Nothing named, and never the person | Yes |
| From the staff queue | Named when it had one source, not when it had two | Yes |
| No source at all | Nothing; every old word is as it was | Yes |
| A source that is paused or said no | Not named; the next source takes its place | Yes |
| On an opt-out list by site, page or name, both lists | Not named | Yes |
| On an opt-out list by social account only | Still named (known limit 5) | Switching the source off works |

**Links.** Every link given was https. Refused, with the name left as plain words: http, script links, links with a login in them, plain number addresses in four spellings, `localhost`, `.internal`, calendar and data files, and the partner's feed address. The website and the phone each check https again. The names in finding 4 pass.

## 2. Website and phone

Both at 320 wide, light and dark, normal text and text at double size, with a 56-character name of several words and a 49-letter name in one word.

- The same line, `via NAME`, in the same place, on both. A link when there is one, plain words when there is not.
- Nothing is cut and the name wraps. Contrast is 5.2 or better on the website and 6.8 or better on the phone. The link is 44 high or more on both.
- The website's link is read as "via NAME (opens in a new tab)", and the keyboard opens it. The phone's is read as a link, "via NAME".
- At double text size the website is 416 wide and the phone 324. Both are the same without the line, so this work did not cause it.
- The other words match the hand-over's table.

## 3. Older and newer

| | Result |
| --- | --- |
| Older app, new server | Reads the event and the list; drops the source it does not know |
| New app, older server | Reads both; no line, and every old word is there |

Tried by reading one side's answers with the other side's contract, and by the tests for the page with no source.

## 4. Page sizes

Nothing is over 300 KB. The limit and the check are not touched. Both builds were measured here.

| Page | Main | Merged |
| --- | --- | --- |
| Event | 261.0 KB | 261.0 KB (with no source; the hand-over measured 0.3 KB more with a long name) |
| Events list | 215.7 KB | 215.7 KB |
| Biggest, a plan | 299.7 KB | 299.8 KB |

Three pages moved by 0.6 KB or less between the two runs, one of them down. This work does not touch them.

## 5. Tests

- The new tests against the code without the change: API 6 of 7 red, website 3 of 4, phone 5 of 6. As the hand-over says. The one left in each checks that nothing changes when there is no credit.
- Four test files are new. No older test was changed, so none is weaker.
- Missing: the case in finding 1.

Tests: pass

On the reviewed commit, each whole app once and alone:

- Website: `Test Files  233 passed (233)`, `Tests  3119 passed (3119)`. `First screens: 67 measured, 0 over 300.0 KB; biggest /plans/... at 299.8 KB.`
- Phone app: `Test Files  195 passed (195)`, `Tests  3091 passed | 2 skipped (3093)`

An earlier start of the website run is not counted: the shared packages had not been built in this fresh copy, so its files could not load.

On the merge with main:

- API, the 19 files that touch events and sources, local database: `Test Files  19 passed (19)`, `Tests  276 passed (276)`
- Contracts: `Test Files  30 passed (30)`, `Tests  378 passed (378)`
- Website events pages, their own settings: `Test Files  4 passed (4)`, `Tests  25 passed (25)`
- Types: clean for contracts, API, website and phone. Lint: clean for contracts and API, and for the events folders of the website and the phone.

Not checked:

- A real phone, and a real screen reader. The phone app was its web build, with the text doubled by hand. The hint "Opens the event there" was read in the code only.
- Pressing Enter on the phone's link in that web build opened nothing. Whether its other links do the same was not looked at. It does not apply to touch.
- The two other ways to finding 1, by a person's approval and by a staff merge: read, not run.
- The whole API test suite, and the reader's own tests. This work changes neither the reader nor the database.
- Real partner feeds. None is on.

Verdict: may it land: no. Fix finding 1 first. The rest can wait, but findings 2, 3 and 6 belong before the first partner feed is switched on or a letter is sent.

## Ready rows for docs/OPEN-ITEMS.md

Finding 1 has no row: it is to be fixed before landing.

| Source | File | Finding | Severity |
| --- | --- | --- | --- |
| pxvia1 round 1, #2 | apps/api/src/modules/places/event-source.ts:100 | The opt-out check works out every opt-out again for every link: about 1 second for a list of 100 partner events with 200 opt-outs. Fix: work out each opt-out and link once (tried, about nine times faster), or leave the source out of the list. Before the first partner feed is on. | minor |
| pxvia1 round 1, #3 | apps/mobile/src/features/event/EventScreen.tsx:164 and the website's event page | A tap on "via NAME" is not counted, and the partner letters promise click totals. Fix: a kind for it in the tracking plan. Before a letter is sent. See also pex06 round 2, #4. | minor |
| pxvia1 round 1, #4 | packages/contracts/src/listings.ts:93 | The link rule lets through names that only work inside a network (.lan, .corp, .home.arpa, .localdomain). Older than that work; ticket links too. Fix: add the endings. | low |
| pxvia1 round 1, #5 | apps/api/src/modules/places/event-source.ts:92 | A stored credit that is not text is shown as code. No reader writes one. Fix: take it only when it is text. | low |
| pxvia1 round 1, #6 | services/discovery/src/discovery/writer.py | The reader does not keep a partner's own event link with the sighting, so some partner events show a name and no link. The letters promise a link on every event. Before a letter is sent. | minor |

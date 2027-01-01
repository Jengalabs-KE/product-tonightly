# Partner feed emails: drafts

These are seven draft emails. Each asks a partner for a feed, or for a clear yes to reading their public pages: every night, and again up to once an hour, for the listed facts and whether the event is sold out, cancelled, postponed or moved. Each offers credit with a link and click totals. Each says we store facts and links only.

**Status: drafts. Nothing here has been sent.**

## The seven drafts

Drafts 1 to 4 go to the plan's four ticketing platforms (`plan/10-cheap-discovery-plan.md`, section 8). Each goes to that company only.

| # | File | Who it is for | What is different, and why |
| --- | --- | --- | --- |
| 1 | `01-ticketer.md` | Ticketsasa (ticketing platform) | Feed first, then a yes to a nightly read and re-checks of each event up to hourly. Its terms of use could not be read. |
| 2 | `02-ticketer.md` | Mookh (ticketing platform) | Feed first. Its terms (v1.0, 20 Feb 2026) bar copying without written consent, so the draft asks for written consent by reply. We read Mookh's public pages only, never `/api/`. |
| 3 | `03-ticketer.md` | Quicket (ticketing platform) | Feed first, then a yes to a nightly read and re-checks of each event up to hourly. Its terms of use could not be read. Same wording as draft 1, because we know the same facts about both. |
| 4 | `04-ticketer.md` | Hustlesasa (ticketing platform) | Feed only. We could not read its robots file, so we read nothing on its site until there is a partner deal. The draft does not ask to read its pages. |
| 5 | `05-listing-guide.md` | A Nairobi listing guide | Asks for listings, not events. Asks to read each page nightly and again up to once an hour, because Tilly may also read it when a person asks. |
| 6 | `06-malls.md` | A shopping centre's management | An iCal feed or a monthly email is enough. Same reading words as draft 5. |
| 7 | `07-culture-centres.md` | A culture centre or cultural institute | Same reading words as draft 5. |

## Sending rule

The founder sends. Nothing here is sent by a tool. No script, bot, bulk mailer or automation sends these emails. The founder reads each draft, fills in the placeholders, and sends it himself from a business account.

Send only from a mailbox that is read every day. A reply may ask us to hide something, and the 24-hour clock starts when the reply arrives.

## Before any letter is sent

Nothing goes out before each line here is closed. Each line is a promise in the letters, or in the rules below, that the code does not keep yet.

| # | The promise | Letters | What is missing | Who closes it |
| --- | --- | --- | --- | --- |
| 1 | Every event shows "via [partner]" with a link. For a guide: every listing credits it with a link | all seven | No screen shows it. The event that the apps get has no field for the source's name and link | A piece of its own (pxvia1) |
| 2 | "We share click totals once the beta opens" | all seven | Clicks are counted per place or event, not per partner. The sum per partner must exist before 1 March, or this sentence goes | Not built; row in `docs/OPEN-ITEMS.md` |
| 3 | We read only the facts that the letter lists | all but 04 | The reader keeps more (the two lists under "Rules for every draft") | The founder: add them to the letters, or limit the reader |
| 4 | A feed as JSON, CSV or iCal; a mall may also send a monthly email | all seven; the email 06 | JSON, CSV and iCal are read. Nothing reads an email: a person types those events in | The founder names who does it, or the words go |

Also check on the day: `[PLANSY LINK]` opens, the mailbox is read every day, and the beta date and the 300 people are still true.

Closed in the code, each held by a test (made-up pages only, no real site was read):

- **At most once an hour, whoever asks.** The listing guide's reader and the venue crawl share the limit too. With no database to share, they do not start.
- **No descriptions or posters.** The text of a feed (partner, iCal, RSS) is not stored, and what an earlier version stored goes at the next run.
- **"Last checked" is the time when the facts shown were read.** Kept facts carry their own time of reading, and a page that answers with an error does not count as checked. A re-check moves the time on only when the page is still the page the facts came from. A listing that a person approved, edited or joined moves on only when it shows what was read. An event made of two sources is as old as the older read. Publishing a find in the console, or joining it to an event, does not set it to that moment. One way is still open: saving a correction on an event's page there does (`docs/OPEN-ITEMS.md`).
- **A no counts at once**, also during a run, and a site that refuses one of our readers rests for all of them.

## Placeholders

Text in square brackets is a placeholder. Fill it in before sending.

- `[ORGANISATION NAME]`: the partner's public name, for drafts 5 and 7. Drafts 1 to 4 name the company already.
- `[MALL NAME]`: the mall, for draft 6 only.
- `[PUBLIC CONTACT PAGE]`: the partner's own published business contact route, such as a contact form or a general business address they publish. Never a staff member's personal address or phone number.
- `[SENDER NAME AND ROLE]`: the founder's name and role, typed in by the founder at send time.
- `[PLANSY LINK]`: the Plansy web address, so the partner can look us up. Do not send until it exists.

## Rules for every draft

- Send only to a business route the partner publishes.
- Never add a personal email address, phone number or a named person's details to a draft.
- Keep the drafts under 150 words each.
- One email, then stop unless the partner replies.
- If a partner says no or asks us to stop, do not write again.
- A no to reading: add the partner's site to the opt-out list. Its reader stays off.
- No reply is not a yes. The founder decides whether a reader goes on without one (`plan/10`, section 6).
- A reply that asks us to hide something or to stop is a takedown. Log it. Hide what they name within 24 hours of the reply arriving. Add the partner to the opt-out list. If it comes from a ticketing company, tell the founder at once (`ops/handbook/CURATOR-HANDBOOK.md`, section 5).
- A yes to reading pages covers only what the draft says: public pages; the nightly read; reading a page again, never more than once an hour; the facts listed; and the event's status (sold out, cancelled, postponed or moved). Keep the reply.
- **One limit for every read** (`services/discovery/src/discovery/page_reads.py`, `services/agents/src/live/page-reads.ts`): the same page is asked for at most once an hour, whoever asks: the nightly read, the re-check, a retry, a forward, two jobs at once, the venue crawl, the listing guide's reader, or Tilly when a person asks. Whoever comes sooner gets what we kept, with the time those facts were read, or is told that it was not looked up again. A page that lists several events is one page: one read counts for all of them. The page's `robots.txt` is the site's own rule book. It is not counted, and it is obeyed.
- What the re-check does inside that yes (`services/discovery/src/discovery/freshness.py`): it re-checks an event's page weekly when the event is more than 7 days away, daily in the last 7 days, every 3 hours in the last 24 hours and on the day, and hourly in the 6 hours before the start and until the event leaves Plansy. Business events get one more re-check 14 days and one 3 days before. Weekend events get one more on Thursday afternoon and one on Friday afternoon. A page that is gone (404 or 410) marks the event as removed, and a person looks at it. Any other error changes nothing. If the reader is ever changed to read more often or to read other facts, ask the partner again first.
- When a person asks, Tilly may read a public page that a web search finds. She never reads the four ticketing platforms (drafts 1 to 4): they are on her never-read list. A page of a listing guide, a shopping centre or a culture centre (drafts 5 to 7) she may read, inside the hourly limit, the partner's no and the site's `robots.txt`.
- The reader keeps more than the drafts list. Before any draft is sent, the founder either adds these to the draft's list or limits what the reader keeps. A test holds these two lists to what the reader really keeps (`services/discovery/tests/test_partner_facts.py`).
  - Event facts kept beyond the drafts: address, area, map point, organiser, performers, age limit, category, online or not. Draft 5 lists the address, but not the venue's name.
  - Place facts kept beyond draft 5: area, map point, category, phone, website, Instagram, opening hours, cuisine, menu link, booking link, way to book.
- Click totals: we promise only to count clicks to the partner's pages and share the totals once the beta opens on 1 March. No monthly report is promised. The founder shares the totals, until the curator starts on 1 Feb, and only when a partner asks. The count on main is kept per place or event, not per partner, so the per-partner sum must exist before 1 March.
- Data rule (repo rule 1): place and review data follows `docs/product/08-places-data-plan.md`. We never write our own scraper that bypasses bot protection, CAPTCHAs, logins or rate limits, and never scrape logged in. Store facts and links, credit sources, honour takedowns within 24 hours.

# Check: pl3-fix4, one event or two on a shared booking link

Round: 3 (last short check, only the change)
Findings: 5
Blockers: 0
Majors: 0

Checked: the pl3-fix4 branch at 8c609e0c, against the pl3-fix3 code it starts from. Read by a session that did not write it. Report only, nothing fixed. All data made up. Paths are under `services/discovery/` unless they start with another folder.

## Are the two majors closed?

- **Major 1 (two events on one link merged): closed.** Two ids at one source, or two different addresses, now give two items and a question to a person. Tried with partner ids, with no ids, and with "Brew Bistro" and "Brew Bistro Karen". The old code called the two-id and two-address pairs one event.
- **Major 2 (moved time ignored, no id column): closed.** The new time is kept as its own item and a person is asked. Tried 19:00 moved to 18:00, 19:15, 20:30 and 21:00. With partner ids the time still updates by itself.

What a person's answer does next has gaps (findings 1 and 2). Neither can happen today: no partner source is configured. **Fix both before any partner source is switched on.**

## Findings

1. **[minor now; fix before switch-on] src/discovery/writer.py:663-684: after a person approves both events, the writer can join them again.** The writer matches on the ticket link without ids or addresses.
   - Trigger: two branches on one link are queued. Run `discovery resolve --resolution approved` on both. The first gets a listing. The second is attached to it, so its own listing never appears, with no error. Same result for "Java House Westlands" and "Java House Ngong Road".
   - In the console, publishing the second is refused with a conflict: `events` allows one row per ticket link, and the publish step sends the link (supabase/migrations/20261212380000_pdven_hours_publish.sql:86). Clearing the ticket link in "edit and publish" should get past it.
   - Why minor: the source is off, this code is older than the fix, and the console refuses instead of giving a wrong result.
   - Smallest fix: when a person approved the item (`human_resolved`) and the live match rests only on the ticket link, insert a new listing without the link, as line 696 already does for another date of a series.

2. **[minor now; fix before switch-on] README.md:551-554, src/discovery/store.py:520 with dedupe.py:194, writer.py:663-689: some natural answers to a moved time still lose the new time.** Only for feeds with no ids.
   - Answer "same event" on the command line (`merged`): the time is picked by record id, not by which is newer. The old time stayed in 33 of 60 made-up cases, also after the next run.
   - "Merge" in the console never changes the listing's time (read in the SQL, not run).
   - Approve the new item on the command line: it is attached to the old listing, which keeps the old time.
   - Follow the README and remove the old listing first, then approve on the command line: the writer refuses the new one because it matches a removed listing. Then neither is shown.
   - Smallest fix: change the README to "edit the time on the existing listing in the console, then reject the new item". Also let the newest `fetched_at` win between two records of one source in `merge_items`.

3. **[minor] src/discovery/dedupe.py:411: a real duplicate goes to a person when two sources word one address differently, even at the same map point.** "ABC Place, Waiyaki Way" and "ABC Place, Westlands", same link, same venue id and same coordinates: "ask". Without the ticket link the same pair merges. A live listing in such a pair is hidden until the person decides. The rule covers every source, not only partners. Smallest fix: skip the address doubt when both have map points within 150 m.

4. **[minor] src/discovery/dedupe.py:346-357: some different addresses are not seen as different.** Two sources, one link: "Moi Avenue" and "Moi Avenue, Mombasa" merge, and so do two addresses in a non-Latin script (their words are dropped). A pair where only one side has an address also merges. Two ids at one source still catch all of these. Smallest fix: treat an address that is given but leaves no words as "differs" unless the raw texts are equal.

5. **[minor] src/discovery/writer.py:121: the queue card does not say why a person is asked.** "Possible duplicate of ..." has no reason code, so the card shows "new source" or "mid confidence". The full reason is saved in the notes, but I found no place in the console that shows them. The card names a matching listing only when one is already live or hidden. For two new branches there is no hint that they are a pair. Older than this fix, but more pairs reach it now. Smallest fix: show the saved notes on the card.

## The questions in the brief

| Question | Answer |
|---|---|
| Does the new rule merge two different events in a common case? | No. It only adds reasons to ask. Every pair it changes went from "same" to "ask". |
| Does it lose a moved time? | Not by itself. A person's answer can (finding 2). |
| Is a real duplicate still found? | Yes. Two sources, one link: merged with the same address, a shorter or longer form, "Rd" for "Road", a postcode, or one address missing. Other wording goes to a person (finding 3). |
| Does a third source chain two events together? | No. It joins one of them; the other stays apart and is queued. |
| Can a listing stay hidden with nobody told? | Not found. Each hidden item had an open question: after a second event joined a live one, after a second run, after the other item was rejected, and after the other left the feed. Approving brought it back. Questions are due in 2 or 12 hours, and overdue ones are counted by the monitor (`queue_overdue`). The card does not say why (finding 5). |
| Is the source off in every city? | Yes. `nairobi.toml` is the only city file and its partner block is all comments. |

A week apart on one link is still two dates, not a question. The two small extra fixes (line break in an iCal title or venue; one moment written two ways) work in their tests.

## Tests

Tests: pass

Run in `services/discovery`, offline, only the three files named in the brief:

- `tests/test_event_matching.py`: `106 passed, 3 skipped in 0.20s`
- `tests/test_partner.py`: `68 passed in 0.63s`
- `tests/test_partner_feeds.py`: `32 passed, 1 skipped in 0.61s`

The skipped tests need Postgres and were not run. Own checks used the real importer and store on SQLite. The writer was run with the repository's own stand-ins for its database calls. The one-link rule was tried on a small throwaway Postgres table with the same column and index, not on the full schema. Hiding a live row in `events`, and the console itself, were read, not run.

## Verdict

Verdict: clean for landing with the source off. No blockers, no majors. Findings 1 and 2 are conditions for switching on any partner source.

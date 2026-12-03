# Review: pex06, check 2 (targeted check of fix2)

Check: 2
Fixed: 2
Still open: 0
Tests: pass

Reviewed: `git diff d5319ac60^1 d5319ac60` (fix2 merged into `oracle/pex06`), read against the code on `oracle/pex06` at d5319ac.
Reviewer: a fresh session that did not write this code. Model opus, effort high.

## Round 2's majors

1. **Fixed.** The "once a night" ask is gone from all seven drafts (`grep -i "once a night"` prints nothing). Line 11 of 01, 02, 03, 05, 06 and 07 now asks to read public pages "nightly, and each event up to hourly", and adds the status (sold out, cancelled, postponed or moved). That matches the scheduled re-check: hourly in the 6 hours before the start and after it (freshness.py:36-37), every 3 hours on the day (:38-39), daily within 7 days (:40-41), weekly beyond that (:42-43), and one more check on Thursday and Friday afternoon (:58-68). Each check fetches the ticket page or source page (:146-151, :188). The four statuses are read at freshness.py:83-86 and :98-121. README.md:3, :45 and :46 say the same and give the real schedule. Every draft is under 150 words (highest 149). Judged against the code, the scheduled path is described truly. Three other paths are not covered; see new findings 1 to 3 below. Findings 2 and 3 are edge cases in the same re-check. Finding 1 is a second reader that this major's text did not name.
2. **Fixed.** "We will list your events only from a feed you send us" is gone (04-ticketer.md:11; `grep -n "only from a feed"` prints nothing). Dropping it without the suggested replacement is the right call. The fixer is right that "So a feed is the only way we can take events from you" would also be untrue, because promoter and venue submissions and forwarded posters bring Hustlesasa events in (plan/10:23, :176). The remaining "We do not read your site." is true for the discovery service: every fetch path goes through `no_parser_site` (fetch.py:247-249; sites.py:42-46), including re-checks and robots.txt. It is not held for the concierge's page reader; see new finding 1.

## New findings

1. [major] ops/messages/partner-feeds/01-ticketer.md:11 (same in 02, 03, 05, 06, 07; README.md:45; 04-ticketer.md:11) **The concierge's page reader reads partners' event pages whenever a user asks, outside "nightly, and each event up to hourly".**
   - What happens: in an Ask at level 2, the finder takes the top web search results and reads each page with our own reader (services/agents/src/finder/router.ts:530-542). The plan budgets about 3 pages for each uncached Ask (plan/10:224) and switches this reader on at the concierge go-live (plan/10:286; `TILLY_READER=own`, services/agents/src/live/config.ts:49, :59-68). It runs at any hour and once per Ask, not on the re-check schedule.
   - Nothing keeps it off partner sites. A search for tonight's events in Nairobi will often return Ticketsasa, Mookh or Quicket event pages, and the reader even lists them as known ticketing domains (page-reader.ts:50). Its never-fetch list covers social sites and Google only (page-reader.ts:60, :382). It does not check the discovery site list or the held ticket sites (compare fetch.py:247-251). Only opt-outs stop it (router.ts:537).
   - So a partner's "yes" to the drafted ask would not cover these reads. README.md:45 ("A yes to reading pages covers only what the draft says") cannot be kept once the concierge is live. For Mookh, whose terms need written consent (README.md:14), reads outside the consented scope are reads without consent. The reader also reads the three ticket sites before any partner yes and before the founder switches them on, which discovery holds back.
   - For 04: "We do not read your site" holds for this reader only because Hustlesasa's robots URL returns an app page, which the reader treats as "fetch nothing" (page-reader.ts:442). The reader still requests `hustlesasa.com/robots.txt`. It would read Hustlesasa pages as soon as that host serves a readable robots file. `hustle.events` (sites.py:42) is not in its lists at all.
   - Not brought by fix2: the concierge reader predates it, and rounds 1 and 2 checked the discovery service only. It is the on-demand path this check was asked to attack, and it makes the new words untrue in normal use once the concierge is live.
   - Suggested fix: a code task outside pex06. Make the page reader refuse every site with `parser=False` in sites.py, every held ticket site, and any partner host whose yes does not cover reads made when a user asks. The drafts are then true as written, and the held sites stay unread. The other way is wording: add "and when a user asks about one of your events" to the ask in 01 to 03 and 05 to 07 and to README.md:45. That needs a trim elsewhere, because 02 and 05 have no word spare. It cannot fix 04, whose sentence needs the code hold.

2. [minor] services/discovery/src/discovery/freshness.py:193-197 (and :58-68, :161-164) **"Up to hourly" is not a ceiling on two edge paths.**
   - A network error (timeout, refused connection, failed DNS) gives a FetchError without an HTTP code. The job then `continue`s without moving `next_check_at` or setting `last_checked` (:193-197). The event is due again at the next 15-minute tick (schedule.py:1-9, :216), so while a partner's site keeps failing, its page is requested up to 4 times an hour. A struggling site gets hit hardest.
   - The weekend check runs at the first tick after noon on Thursday and Friday if `last_checked` is before noon (:62-68). An event checked at 11:45 is fetched again at 12:00. During the error case above it repeats every tick.
   - The fix hand-over's "Every step is slower than or equal to hourly, so 'up to hourly' is the ceiling for all of them" is not true of these paths. Its Known limits note that "nothing in the code holds a host to it" is right.
   - Suggested fix: a code task outside this part. On a network error, set `next_check_at` to at least an hour on. Skip the weekend check when the event was checked in the last hour. Until then, add one line to the README naming the exception.

3. [minor] services/discovery/src/discovery/adapters/jsonld.py:228 with freshness.py:148-149 and fetch.py:205-206, :220-221 **A page that lists several events is re-read once per event, so more than once an hour.**
   - When an event's markup has no own link, its ticket link falls back to the page itself (jsonld.py:228). The re-check then fetches that same page for each of its events.
   - The fetcher drops repeat fetches only within one tick. Events with different start times fall due on different ticks, so a mall's or culture centre's single events page can be read 2 to 4 times an hour on a busy day.
   - "Each event up to hourly" stays true per event. But 06 asks to read "your public events page" (one page), and README.md:45 says "a re-check of each event's page, never more than once an hour". A partner will read both as a cap per page.
   - Outside this check, for the code owner: `detect_event_status` takes the first event in the page's markup (freshness.py:101-116). On a shared page, one event's sold-out or cancelled status is copied to every event on it.
   - Suggested fix: a code task to drop repeat re-checks of one URL within an hour and match the right event on the page. Until then, add a README line saying "a page that lists several events may be read once for each".

4. [minor] ops/messages/partner-feeds/01-ticketer.md:11 (fact lists in 01 to 03 and 05 to 07; README.md:45 "the facts listed") **The reader keeps more facts than the drafts list.**
   - Events: the markup reader also keeps the organiser (when it is a business), performers, age range, address, map point, and free and online flags (adapters/jsonld.py:208-237; the ticket-site reader builds on it, adapters/ticketing.py:262-268).
   - Places, for 05: it also keeps phone, opening hours, cuisine, price level and an Instagram link (jsonld.py:270-283). 05 lists name, address, date, time, price and link.
   - Not brought by fix2. The lists date from fix1, and fix2 rightly added the status. A partner's yes to "the facts listed" does not cover these.
   - Suggested fix: name them in the drafts ("title, date, time, venue, organiser, line-up, price, ticket link"), or narrow what is kept from partner pages. If neither fits the word count, add a README line saying the reader also keeps these facts, and decide before sending.

5. [low] ops/messages/partner-feeds/README.md:46 **The schedule line leaves out two things the re-check does.**
   - Business events get two more checks, 14 and 3 days before the start (freshness.py:44-48).
   - A 404 or 410 answer marks the event removed (:99-100).
   - Neither is faster than hourly. Suggested fix: add both to the line.

6. [low] ops/messages/partner-feeds/01-ticketer.md:11 (also 02, 03) **The feed ask lost "public" and "with ticket links".**
   - "A feed ... of your Nairobi events" could bring private or invite-only events.
   - A feed without links loses the "via X with a link" credit that the referral code depends on. The ticket link is still named in the reading ask, so nothing untrue was added.
   - Suggested fix: restore "public" and "with ticket links" if a trim elsewhere allows.

Checked and fine:
- "A reply saying yes is enough" (and 02's "Your written consent by reply is enough") still follows the reading question directly, so it reads as a yes to reading. "Or may we" in place of "If not, may we" keeps the feed first.
- The shorter click sentence ("We share click totals once the beta opens.") is the same in all seven. It no longer claims we count clicks today, and it fits README.md:47.
- Nightly read plus re-check: both run in one tick through one fetcher, whose cache stops a double read of the same page in that tick. Saving an item resets its re-check timer (pipeline.py:274), so the nightly read does not add a second check within the hour.
- Several events on one ticket site: that is one read per event per hour at most on the scheduled path, as the drafts say. It is not a separate finding.
- The manual `recheck` command (cli.py:163-165) runs only items that are due, so it adds no extra reads beyond findings 2 and 3.
- No address, phone number, personal name or AI vendor name was added (grep below; the diff read by eye).
- Process note: the fix hand-over says it used `sed -i` once, which its brief forbade. The diff shows only the intended click-sentence change from it.

## Tests (run from the repo root on this branch, at d5319ac plus this check's own files)

```
$ timeout 900 python3 ops/tools/opscheck.py validate
OK: 8 data files checked, 0 problem(s)

$ wc -w ops/messages/partner-feeds/0*.md
 148 ops/messages/partner-feeds/01-ticketer.md
 149 ops/messages/partner-feeds/02-ticketer.md
 148 ops/messages/partner-feeds/03-ticketer.md
 120 ops/messages/partner-feeds/04-ticketer.md
 149 ops/messages/partner-feeds/05-listing-guide.md
 148 ops/messages/partner-feeds/06-malls.md
 148 ops/messages/partner-feeds/07-culture-centres.md
1010 total

$ grep -r -n -i "once a night" ops/messages/partner-feeds/
(no output)

$ grep -r -n -E "@|\+?[0-9]{9,}" ops/messages/partner-feeds/
(no output)

$ grep -n "only from a feed" ops/messages/partner-feeds/04-ticketer.md
(no output)
```

All five gave the wanted output: `Tests: pass`. The tests check wording, not truth. The verdicts rest on the code reading above.

## For the merge seat

- Round 2's two majors are fixed as asked.
- New finding 1 is a major, but fix2 did not bring it. It is a product gap: the concierge reader ignores the site list. It should be settled before any draft is sent, ideally by a small code task that holds partner and switched-off ticket sites in the concierge's page reader. Merging these drafts as drafts harms nothing, because nothing is sent.
- Findings 2 to 4 are worth one README line each, or a code task for the discovery owner.

No pnpm, database test or GitHub Action was run.

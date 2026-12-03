Status: finished
Model and effort I ran as: fable (Fable 5.2), medium
What I did: Copied the seven drafts from oracle/pex06-emails-mac (95b90247) without a merge, then fixed majors 1, 2 and 3 in one commit each and minors 4 to 9 in one commit. Wording only. Nothing was sent, no partner site was visited, nothing was pushed (the launch note says commit only).
Files changed:
- ops/messages/partner-feeds/01-ticketer.md (Ticketsasa)
- ops/messages/partner-feeds/02-ticketer.md (Mookh)
- ops/messages/partner-feeds/03-ticketer.md (Quicket)
- ops/messages/partner-feeds/04-ticketer.md (Hustlesasa)
- ops/messages/partner-feeds/05-listing-guide.md
- ops/messages/partner-feeds/06-malls.md
- ops/messages/partner-feeds/07-culture-centres.md
- ops/messages/partner-feeds/README.md
- .handover/pex06-emails.md (copied as it was, not edited)
- .handover/pex06-fix1.md (this file)
Wiring files touched: none

Commits, in order: 443cc8ac hand-over started; bd9e3768 copy of the drafts alone; 90adcfc4 major 1; b701fa0b major 2; 923c132d major 3; a1e9d585 minors 4 to 9; then this hand-over.

Tests run and result: all pass. Raw output, run at a1e9d585:

```
$ python3 ops/tools/opscheck.py validate
OK: 8 data files checked, 0 problem(s)

$ wc -w ops/messages/partner-feeds/0*.md
 148 ops/messages/partner-feeds/01-ticketer.md
 149 ops/messages/partner-feeds/02-ticketer.md
 148 ops/messages/partner-feeds/03-ticketer.md
 138 ops/messages/partner-feeds/04-ticketer.md
 145 ops/messages/partner-feeds/05-listing-guide.md
 143 ops/messages/partner-feeds/06-malls.md
 143 ops/messages/partner-feeds/07-culture-centres.md
1014 total

$ grep -r -n -E '@|\+?[0-9]{9,}' ops/messages/partner-feeds/
(no output: no match)

$ grep -r -i -n -E 'claude|anthropic|openai|haiku|sonnet|gpt' ops/messages/partner-feeds/
(no output: no match)

$ grep -r -n -E 'use us|Many of those plans|monthly total|monthly count' ops/messages/partner-feeds/
(no output: no match)

$ grep -L "open a beta for 300 people on 1 March" ops/messages/partner-feeds/0*.md
(no output: every draft has the line)

$ grep -n -E 'Ticketsasa|Mookh|Quicket|Hustlesasa' ops/messages/partner-feeds/README.md
13:| 1 | `01-ticketer.md` | Ticketsasa (ticketing platform) | Feed first, then a yes to a nightly read. Its terms of use could not be read. |
14:| 2 | `02-ticketer.md` | Mookh (ticketing platform) | Feed first. Its terms (v1.0, 20 Feb 2026) bar copying without written consent, so the draft asks for written consent by reply. We read Mookh's public pages only, never `/api/`. |
15:| 3 | `03-ticketer.md` | Quicket (ticketing platform) | Feed first, then a yes to a nightly read. Its terms of use could not be read. Same wording as draft 1, because we know the same facts about both. |
16:| 4 | `04-ticketer.md` | Hustlesasa (ticketing platform) | Feed only. We could not read its robots file, so we read nothing on its site until there is a partner deal. The draft does not ask to read its pages. |

$ grep -rhoE '\[[A-Z ]+\]' ops/messages/partner-feeds/0*.md | sort -u
[MALL NAME]
[ORGANISATION NAME]
[PLANSY LINK]
[PUBLIC CONTACT PAGE]
[SENDER NAME AND ROLE]

$ grep -n -E '^Please send' (the seven drafts): line 11 of each
01-ticketer.md:11:Please send a feed (JSON, CSV or iCal) of your public Nairobi events with ticket links, and a referral code. If not, may we read your public event pages once a night for the title, date, time, venue, price and ticket link? A reply saying yes is enough.
02-ticketer.md:11:Please send a feed (JSON, CSV or iCal) of your public Nairobi events with ticket links, and a referral code. If not, may we read your public event pages once a night for the title, date, time, venue, price and ticket link? Your written consent by reply is enough.
03-ticketer.md:11:Please send a feed (JSON, CSV or iCal) of your public Nairobi events with ticket links, and a referral code. If not, may we read your public event pages once a night for the title, date, time, venue, price and ticket link? A reply saying yes is enough.
04-ticketer.md:11:Please send a feed (JSON, CSV or iCal) of your public Nairobi events with ticket links, and a referral code. We do not read your site. We will list your events only from a feed you send us.
05-listing-guide.md:11:Please send a feed (JSON, CSV or iCal) of your listings. If not, may we read your public listing pages once a night for the name, address, date, time, price and link? A reply saying yes is enough.
06-malls.md:11:Please send an iCal feed of your events, or a monthly email. If not, may we read your public events page once a night for the title, date, time, place, price and link? A reply saying yes is enough.
07-culture-centres.md:11:Please send a feed (JSON, CSV or iCal) of your upcoming events. If not, may we read your public event pages once a night for the title, date, time, venue, price and ticket link? A reply saying yes is enough.

$ git diff --stat be34fb64 HEAD   (at a1e9d585; the .review and pex06-rev1 rows came with the branch, I did not touch them)
 .handover/pex06-emails.md                        | 32 ++++++++++
 .handover/pex06-fix1.md                          |  6 ++
 .handover/pex06-rev1.md                          | 57 +++++++++++++++++
 .review/pex06-r1.md                              | 81 ++++++++++++++++++++++++
 ops/messages/partner-feeds/01-ticketer.md        | 20 ++++++
 ops/messages/partner-feeds/02-ticketer.md        | 20 ++++++
 ops/messages/partner-feeds/03-ticketer.md        | 20 ++++++
 ops/messages/partner-feeds/04-ticketer.md        | 20 ++++++
 ops/messages/partner-feeds/05-listing-guide.md   | 20 ++++++
 ops/messages/partner-feeds/06-malls.md           | 20 ++++++
 ops/messages/partner-feeds/07-culture-centres.md | 20 ++++++
 ops/messages/partner-feeds/README.md             | 47 ++++++++++++++
 12 files changed, 363 insertions(+)
```

No `pnpm`, database test or GitHub Action was run: Markdown only.

Findings:
1. Fixed (90adcfc4). Line 9 of all seven is the approved line, word for word. The mall sentence and the flattery lines are gone.
2. Fixed (b701fa0b, wording finished in a1e9d585). 01 Ticketsasa, 02 Mookh, 03 Quicket, 04 Hustlesasa; each names the company in the title, subject, greeting and credit. The README index names each and says what differs and why. File names kept.
3. Fixed (923c132d). Line 11 of each draft says what we would read (public pages), how often (once a night), which facts, and that a reply is enough. Hustlesasa has no such ask: feed only.
4. Fixed. Every draft now says "We count clicks to your pages and share the totals once the beta opens." The README says no monthly report is promised.
5. Fixed. README "Rules for every draft" has the takedown line (log, hide within 24 hours of arrival, opt-out list, tell the founder for a ticketing company) and "Sending rule" says send only from a mailbox read every day.
6. Fixed. Every draft ends "Not interested? Reply and we will not write again." and signs with `[PLANSY LINK]`, listed in the README. Nothing is said about Kenyan law.
7. Fixed (in 923c132d and a1e9d585). Formats are named; the four ticketer drafts ask for a referral code; the mall draft offers "an iCal feed ... or a monthly email".
8. Fixed. The README data rule is now repo rule 1's words with the pointer to docs/product/08-places-data-plan.md.
9. Fixed. One wording for the click offer in all seven; 05 credits "with a link"; flattery dropped; 06 uses `[MALL NAME]` only; 03's subject names Quicket; README row 1 says "ticketing platform".
10. Done here: raw output above, one line per claim below.

Self-check against the brief:
- Approved line in all seven, none reads as live: the third grep gives no match and `grep -L` prints nothing (above). I also read each file: no other sentence says anyone uses Plansy.
- 01 to 04 each for one named platform, README names it, they differ as the facts differ: README lines 13 to 16 (above). Mookh asks for written consent; Hustlesasa is feed only; Ticketsasa and Quicket are feed first with the same wording (see Known limits).
- Each draft asks clearly: the seven line 11s are pasted above.
- Each under 150 words: `wc -w` above; the highest is 149.
- README placeholders match those used: five used (above), the same five listed in README "Placeholders".
- Each minor fixed or named: see Findings; none left out.
- No address, number, personal name or AI vendor name; nothing sends: the two greps give no match; `git diff --stat` shows Markdown only, no script.
- Hand-over says finished and is committed. Not pushed: the launch note at the top of the brief says never push, the orchestrator reads the folder.

Claims a partner would read as fact, and where each is backed:
- "Plansy is a new Nairobi app where groups of friends decide where to go and book it together": ops/messages/claim-it-free.md:51 (approved wording).
- "We open a beta for 300 people on 1 March": ops/messages/claim-it-free.md:60; plan/13-mvp-and-phases.md:18 and :269.
- "once a night": plan/10-cheap-discovery-plan.md:117 (nightly crawl budget). The plan also has hourly re-checks for events in the next 36 hours; see Known limits.
- "title, date, time, venue, price and ticket link" / "facts and links only, never descriptions or posters": docs/product/16:15, 16:119, 16:219 and docs/product/09:28, as the round 1 review checked; I did not re-read them.
- "Every event shows 'via <company>' with a link": plan/10:174 ("via Mookh" credit on every card).
- "We count clicks to your pages": plan/13:68 (every link-out is tracked, partial in beta); the review notes the counting module is merged (761daea1) but not mounted yet.
- "share the totals once the beta opens": a promise, not a fact; the brief's wording for finding 4. See Known limits.
- "Ask and we hide any event within 24 hours": repo rule 1; ops/handbook/CURATOR-HANDBOOK.md:143-152.
- Mookh, "Your written consent by reply": plan/10:135 (terms v1.0, 20 Feb 2026, bar copying without written consent); public pages only, plan/10:124.
- Hustlesasa, "We do not read your site": plan/10:126 and :135 (no parser; the fetcher refuses it).
- Mall, "an iCal feed ... or a monthly email": plan/10:177.
- "Not interested? Reply and we will not write again": README rule "do not write again".

Known limits:
- The "Send to:" line is now "To:" in all seven, and "Thank you" is gone, to fit the new sentences under 150 words. Line 9 and line 11 are still the approved line and the ask.
- 01 (Ticketsasa) and 03 (Quicket) have the same wording apart from the name. The plan knows the same facts about both (feed first, terms unread), so I did not invent a difference. The README says so.
- The Mookh draft asks for "written consent by reply" but does not quote Mookh's terms or say "never /api/"; there was no room under 150 words. The README row says both. Whether a reply by email is the "written consent" Mookh's terms mean is for Nilay's terms check.
- "once a night" is what a yes covers. The plan's hourly re-check of events in the next 36 hours (plan/10:117) is not covered by that yes; the README says a yes covers only what the draft says.
- Nobody owns sharing the click totals yet, and the counting is not mounted in the app. The promise has no date beyond "once the beta opens".
- `[PLANSY LINK]`: I do not know that a Plansy web address exists. The README says do not send until it does.
- A daily-read business mailbox may not exist yet (STATUS.md, 30 Nov, per the review). The README requires one before sending.
- Kenyan law on unsolicited commercial email was not checked.
- No partner site, terms page or contact route was read in this part.
- The copied `.handover/pex06-emails.md` names the model its builder ran as. I left it as it was; it is a hand-over, not a partner file.

What is left or risky: one targeted re-check of findings 1 to 3 (the review's own advice). The founder fills in the placeholders and sends by hand.
Blocked on (only if blocked): n/a

## Founder said
nothing

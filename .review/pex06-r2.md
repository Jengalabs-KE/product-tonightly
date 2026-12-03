# Review: pex06, round 2 (draft partner emails, never sent)

Round: 2
Findings: 6
Blockers: 0
Majors: 2
1. [major] ops/messages/partner-feeds/01-ticketer.md:11 (same words in 02:11, 03:11, 05:11, 06:11, 07:11; rule at README.md:45) "once a night" is not what our reader does, so a partner's yes would not cover it. The nightly source read is once a night. But every event is also re-checked by fetching its ticket page: daily in the next 7 days, every 3 hours on the day, hourly in the 6 hours before start, and once more on Thursday and Friday afternoon for weekend events (services/discovery/src/discovery/freshness.py:31-43, :58-68, :146-152, :187-189; docs/product/16-discovery-and-freshness-agents.md:185; plan/10-cheap-discovery-plan.md:65 and :117). The schedule runs that job on every 15-minute tick, day and night (schedule.py:1-9, :216). A site is either held (never fetched) or fully on (fetch.py:209-214, :250); there is no setting that keeps a host to one read a night. So the day a reader is switched on from a "yes", it reads that partner's pages up to hourly. The re-check also reads something the draft does not list: whether the event is sold out, cancelled, postponed or moved (freshness.py:83-87, :98-121). README.md:45 says a yes covers only "once a night, the facts listed", but that is a line for a person; nothing in the code keeps to it. This matters most for Mookh, whose terms need written consent (plan/10:135): reads beyond the consent are reads without it. Round 1's example wording used "once a night" and the fix followed it and named the gap under Known limits, so this is not the fixer's slip; it is still untrue as sent. Fix, wording only: ask for what the reader does, for example "may we read your public event pages each night, and more often on the day of an event, for the title, date, time, venue, price, ticket link and whether it is sold out or cancelled?", change README.md:45 to match, and trim elsewhere to stay under 150 words (01 to 03 have 1 or 2 words spare). The other way (keep "once a night" and build a per-host cap on re-checks before any reader is switched on) is a code task outside this part.
2. [major] ops/messages/partner-feeds/04-ticketer.md:11 "We will list your events only from a feed you send us" is a promise normal use breaks. The draft's own "your public Nairobi events" means events sold on Hustlesasa. Those reach Plansy by other built routes with the Hustlesasa ticket link on them: promoter and venue submissions and forwarded posters (plan/10:23, source 1, "highest" value; plan/10:176). The code stops only our fetching of Hustlesasa (sites.py:42-46, :124-135; fetch.py:247-249); nothing drops or hides an event whose ticket link is on hustlesasa.com or hustle.events. So Hustlesasa can see one of its events on Plansy with no feed sent, after we wrote that this would not happen. "We do not read your site" is true and backed. Round 1 asked only for "never read by us, feed only"; the second sentence goes further than the plan. Fix: replace it with "So a feed is the only way we can take events from you." or drop it. README row 4 (README.md:16) is right as it is.
3. [minor] ops/messages/partner-feeds/README.md:43-45 The README does not say what a "no" to reading, or no reply, means for the reader. Drafts 01, 02, 03, 05, 06 and 07 now ask "may we read your public pages?". The Ticketsasa, Mookh and Quicket parsers exist and wait only for the founder's yes after the terms check (sites.py:3-5), not for the partner's. README.md:44 covers a reply that asks us "to hide something or to stop"; README.md:43 covers "do not write again". Neither says that a "no" to reading puts that host on the opt-out list so its reader stays off, or that silence is not a yes. Fix: two lines under "Rules for every draft": "A no to reading: add the partner's site to the opt-out list; its reader stays off." and "No reply is not a yes. The founder decides whether a reader goes on without one (plan/10 section 6)."
4. [minor] ops/messages/partner-feeds/01-ticketer.md:13 (line 13 of all seven; README.md:46) The click-total promise has no owner and no built sum. Round 1's finding 4 is fixed as asked: the monthly total is gone and the README says no monthly report is promised. What is left: "We count clicks to your pages" is in the present tense in a December email, and nothing counts until the beta (link-out tracking is workstream LO, wave 4, plan/13-mvp-and-phases.md:198 and :267; partial in beta, :68). The count on main is kept per place or event, per link kind and per day (origin/main apps/api/src/modules/linkouts/linkouts.sql:10-15), not per partner, so a partner total is a query nobody has written. The fix hand-over says so under Known limits; the README does not. Fix: one README line naming who shares the totals (the founder until the curator starts on 1 Feb), that they are shared when a partner asks, and that the per-partner sum must exist before 1 March; if words allow, "From 1 March we count clicks".
5. [low] .handover/pex06-emails.md:2 The copied builder hand-over gives the model's full ID, which contains the AI vendor's product name (repo rule 8, decision 146). The fix part added this file to the branch as it was. The drafts and README are clean. Fix: write the model's short name only.
6. [low] ops/messages/partner-feeds/01-ticketer.md:3 and :17-20 (same lines in all seven) Two small losses from the trim. "To: [PUBLIC CONTACT PAGE]" now looks like an email header but holds a web page; "Send to:" read as an instruction. "Thank you" is gone, so each email ends on "Not interested? Reply and we will not write again." and then the sender, with no closing word; the voice rule is "warm" (ops/messages/claim-it-free.md:3). Nothing the done line needs was lost: every draft still has its subject, greeting, ask, credit, stop line, sender and link. Fix: "Thanks," before the sender where the count allows (04 has 12 words spare).
Tests: pass
Verdict: fix needed

## Round 1's majors

| Round 1 major | Now | Evidence |
| --- | --- | --- |
| 1. Drafts said Plansy was already in use | **Fixed** | Line 9 of all seven is the approved line word for word: `grep -c` of the full two sentences gives 1 in each file, and `grep -L` prints nothing (below). It matches ops/messages/claim-it-free.md:51 and :60. My in-use grep (`use us`, `uses us`, `using`, `already`, `users`, `people use`, `popular`, `many`, `trusted`, `leading`, `plans start`, `are planning`, `live`, `launched`) matches nothing in the drafts; the one hit is README.md:31 ("name the company already"). The mall sentence and both flattery lines are gone from the diff. |
| 2. Drafts 03 and 04 were not for ticketing platforms | **Fixed** | 01 Ticketsasa, 02 Mookh, 03 Quicket, 04 Hustlesasa. Each names only its own company in the title (line 1), subject (5), greeting (7) and credit (13); no draft names another company. README.md:13-16 names each and says what differs and why, and each reason matches plan/10:123-126 and :135. 01 and 03 are the same words apart from the name; the README says so, and the plan knows the same facts about both. |
| 3. The permission ask gave nothing clear to say yes to | **Fixed as round 1 asked; not yet safe to act on** | Line 11 of 01, 02, 03, 05, 06 and 07 now says what is read (public pages), how often, which facts, and that a reply is enough. Mookh's says "Your written consent by reply is enough". Hustlesasa's has no reading ask and says "We do not read your site", which the code backs. A partner can now say yes to something clear. But the "how often" is wrong (finding 1), and Hustlesasa's new second sentence over-promises (finding 2). |

## Round 1's minors and lows

| # | Now | Evidence |
| --- | --- | --- |
| 4 monthly total | Fixed as asked; finding 4 is what is left | Line 13 of each; README.md:46 |
| 5 takedown handling | Fixed | README.md:25 and :44; the handbook's section 5 and its step 6 say the same (ops/handbook/CURATOR-HANDBOOK.md:143-152) |
| 6 stop line and who we are | Fixed | Line 17 and `[PLANSY LINK]` at line 20 of each; listed at README.md:35 with "Do not send until it exists" |
| 7 formats and referral code | Fixed | "(JSON, CSV or iCal)" in 01 to 05 and 07; "and a referral code" in 01 to 04; "an iCal feed of your events, or a monthly email" in 06 (plan/10:174, :177) |
| 8 README data rule | Fixed | README.md:47 is repo rule 1's words with the pointer to docs/product/08-places-data-plan.md |
| 9 small mismatches | Fixed | One click sentence in all seven; 05 credits "with a link"; 06 uses `[MALL NAME]` only; 03's subject names Quicket; README says "ticketing platform" |
| 10 thin hand-over | Fixed | .handover/pex06-fix1.md pastes raw output and lists each partner-facing claim with its source |

## The fix hand-over's claim list, checked

| Claim | Backed? |
| --- | --- |
| Approved line; beta for 300 on 1 March | Yes: claim-it-free.md:51, :60; plan/13:18, :269 |
| "once a night" | **No**: true of the nightly source read only (plan/10:117); the re-check is up to hourly (finding 1) |
| Facts listed; facts and links only | Yes for what is stored (round 1 checked the docs; the ticketing parser's own notes say the description is not read, adapters/ticketing.py:277). The re-check also reads sold-out and cancelled status, which the draft does not list (finding 1) |
| "via <company>" with a link | Yes: plan/10:174 |
| "We count clicks ... share the totals once the beta opens" | Partly: tracking is planned for the beta (plan/13:68); no owner, no per-partner sum (finding 4) |
| Hide within 24 hours | Yes: repo rule 1; handbook section 5 |
| Mookh "written consent by reply" | Matches the plan's reading of the terms (plan/10:135: section 13 bars copying without written consent; "Nilay's terms check should weigh" it). Whether an email reply is that consent is a legal point I did not check (see Not checked) |
| Hustlesasa "We do not read your site" | Yes: plan/10:126; sites.py:42-46; fetch.py:247-249 |
| Hustlesasa "only from a feed you send us" | **No** (finding 2) |
| Mall "iCal feed ... or a monthly email" | Yes: plan/10:177 |

## Rules

- No email address, phone number or personal name in the drafts or README (grep below; read by eye too).
- Nothing sends: the part added eight Markdown files under `ops/messages/partner-feeds/` and two hand-overs, and no script (`git diff --name-status 8de678ed 98ba6e01`: 10 files, all added, none outside those two folders).
- No AI vendor named in the drafts or README (grep below). One hand-over does (finding 5).
- Placeholders used: `[PUBLIC CONTACT PAGE]`, `[SENDER NAME AND ROLE]`, `[PLANSY LINK]` in all seven; `[ORGANISATION NAME]` in 05 and 07; `[MALL NAME]` in 06. The same five are listed at README.md:31-35.
- Each draft is under 150 words (highest 149).

## For the merge seat

- Reviewed: `oracle/pex06` at 98ba6e01, the fix diff `8de678ed..98ba6e01`, and `git diff 95b90247 98ba6e01 -- ops/messages/partner-feeds`.
- **Fix first, do not merge as it is.** Nothing here can harm the app; the harm is on send. Two sentences state something the product does not do (findings 1 and 2). Both fixes are wording only, about 15 minutes with the README lines of findings 3 and 4.
- After that, one targeted check of findings 1 and 2 is enough: line 11 of each draft against freshness.py, and the word counts.

## Tests run (in this folder at 98ba6e01)

```
$ timeout 900 python3 ops/tools/opscheck.py validate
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

$ grep -L "open a beta for 300 people on 1 March" ops/messages/partner-feeds/0*.md
(no output: every draft has the line)
```

Extra checks I ran:

```
$ grep -c "Plansy is a new Nairobi app where groups of friends decide where to go and book it together. We open a beta for 300 people on 1 March." <the seven drafts>
1 in each of the seven

$ grep -r -i -n -E 'use us|uses us|using|already|users|people use|popular|many |thousands|trusted|leading|plans start|are planning|live\b|launched' ops/messages/partner-feeds/
ops/messages/partner-feeds/README.md:31:- `[ORGANISATION NAME]`: the partner's public name, for drafts 5 and 7. Drafts 1 to 4 name the company already.

$ grep -r -i -n -E '<AI vendor and model names>' ops/messages/partner-feeds/
(no output: no match)

$ git diff --name-status 8de678ed 98ba6e01
A	.handover/pex06-emails.md
A	.handover/pex06-fix1.md
A	ops/messages/partner-feeds/01-ticketer.md
A	ops/messages/partner-feeds/02-ticketer.md
A	ops/messages/partner-feeds/03-ticketer.md
A	ops/messages/partner-feeds/04-ticketer.md
A	ops/messages/partner-feeds/05-listing-guide.md
A	ops/messages/partner-feeds/06-malls.md
A	ops/messages/partner-feeds/07-culture-centres.md
A	ops/messages/partner-feeds/README.md
```

`Tests: pass` by the brief's meaning: all four commands gave the wanted output. The tests do not test truth; the verdict rests on findings 1 and 2.

## Not checked

- Kenyan law on unsolicited commercial email (round 1's flag stands).
- Any partner's site, terms page or contact route. I read none.
- Whether an emailed "yes" is the "written consent" Mookh's terms mean, and whether the person who replies can give it for Mookh. That is for the founder's terms check.
- Whether a Plansy web address and a daily-read business mailbox exist. The README rightly says do not send until they do.
- The link-out module beyond its table keys on `origin/main`; I did not run it.
- No `pnpm` check, database test or GitHub Action was run (Markdown only; the brief forbids them).

# Review: pex06, round 1 (draft partner emails, never sent)

Round: 1
Findings: 10
Blockers: 0
Majors: 3
1. [major] ops/messages/partner-feeds/01-ticketer.md:9 (also 03-ticketer.md:9, 06-malls.md:9; weaker in 02:9, 04:9, 05:9, 07:9) The drafts tell partners Plansy is in use: "Groups of friends in Nairobi use us to pick a place for the night and book it together", "Groups of friends in Nairobi pick a place and book it together", "Many of those plans start at a mall". Nobody uses the app yet: the closed beta opens 1 Mar 2027 and public launch is 2 Apr (plan/13-mvp-and-phases.md:18), and these emails go out in December (plan/13:336). The same fault was a major in the 30 Nov ops review (STATUS.md:1195), and ops/messages/claim-it-free.md:25, which the builder read "for tone only", forbids it in words. Drafts 02, 04, 05 and 07 say "a Nairobi app where groups ... pick a place and book it together" with no "new" and no date, so they also read as live. Fix: in all seven use the approved line ("Plansy is a new Nairobi app where groups of friends decide where to go and book it together. We open a beta for 300 people on 1 March.") and drop the mall sentence.
2. [major] ops/messages/partner-feeds/03-ticketer.md:9 and 04-ticketer.md:9 (and README.md:11-14) The four "ticketer" drafts are not the plan's four ticketers. plan/10-cheap-discovery-plan.md:174 and decision D1 name them: Ticketsasa, Mookh, Quicket and Hustlesasa, all ticketing platforms. Draft 03 is written to "a venue that sells its own tickets" ("Your venue sells its own tickets") and draft 04 to "a promoter" ("the events you promote"); sent to any of the four, each states something false about the reader. Drafts 01 and 02 are the same email with the words moved. Nothing in the drafts or the README says which draft goes to which company, so Nilay cannot tell. The done line's "four ticketers" is met by count only. Fix: four drafts for ticketing platforms; the README index names the company for each (a company name is not personal data); make them differ by what D1 knows (Mookh: terms need written consent; Hustlesasa: never read by us, feed only; Ticketsasa and Quicket: feed first).
3. [major] ops/messages/partner-feeds/01-ticketer.md:11 (same ask in 02:11, 03:11, 04:11, 05:11, 06:11, 07:11) The permission ask gives the partner nothing clear to say yes to. It asks for "written permission to use the event facts". It does not say that, without a feed, our reader would visit their public event pages (plan/10:174: "permission to read their listing pages"), how often, or which facts it takes (only draft 05:18 lists them). D1 says Mookh's terms bar copying without written consent; a "yes, use the facts" reply would not clearly cover an automated reader on their site, so the Mookh reader could not safely be switched on from it. Fix: one plain sentence in each draft, for example "If you have no feed, may we read your public event pages once a night and take the title, date, time, venue, price and ticket link? A reply saying yes is enough."
4. [minor] ops/messages/partner-feeds/01-ticketer.md:16 (line 16 of all seven) "we ... send you the monthly total" is a new standing promise to every partner that no plan backs. Link-out counting was merged to main after this branch started (761daea1; not mounted in the app yet; counts are staff-only reads). No doc gives ticketers, guides, malls or culture centres a monthly report (plan/10:174 offers "tracked ticket clicks"; the monthly note is for claimed venues, plan/10:175), nobody owns sending it, and there are no clicks to count before 1 Mar. Fix: promise what exists ("we count clicks to your pages and will share the totals with you once the beta opens on 1 March"), or name in the README who sends the monthly figure and from when.
5. [minor] ops/messages/partner-feeds/README.md:34-38 (promise at 01:18 and line 18 of each draft) "Reply and we will hide it within 24 hours" is backed as a rule (repo rule 1; docs/product/16:221-225; ops/handbook/CURATOR-HANDBOOK.md:143-152), but the handbook's clock starts when the message arrives, and the curator starts on 1 Feb. Until then only the sender's mailbox sees the reply. The README does not say a reply asking to hide or stop is a takedown: log it, hide within 24 hours, add the partner to the opt-out list, and escalate a ticketing company's request to the founder (handbook step 6). Fix: add those lines to "Rules for every draft" and "send only from a mailbox that is read every day".
6. [minor] ops/messages/partner-feeds/02-ticketer.md:18 and 04-ticketer.md:18 (all seven in part) No draft gives a way to say "do not write to us again", and none says who Plansy is beyond the name: no company name, website or link where a partner can look us up. Drafts 02 and 04 say "tell us" with no route at all. Kenya has rules on unsolicited commercial messages that may ask for an opt-out and a named sender; I did not check the law, so this is a flag for Nilay or the advocate. claim-it-free.md puts a stop line in every first message. Fix: one closing line ("Not interested? Reply and we will not write again.") and a `[PLANSY LINK]` placeholder, listed in the README; trim to stay under 150 words.
7. [minor] ops/messages/partner-feeds/01-ticketer.md:11 and 06-malls.md:11 The feed ask leaves out what the plan says to ask for. plan/10:174: "a feed (JSON, CSV or iCal)" and "ask for a feed and a referral code"; plan/10:177 for malls: "an iCal or a monthly email". The drafts say only "send a feed", with no format and no referral code, so a willing partner still has to write back to ask what we want. Fix: name the formats in each draft; add the referral-code ask to the ticketer drafts; offer malls the monthly email route.
8. [minor] ops/messages/partner-feeds/README.md:38 The README's "Data rule" ("we collect only from feeds, written permission and public official sources") is not the repo's rule. Rule 1 and docs/product/08-places-data-plan.md also allow Overture, OpenStreetMap, politely read public pages and the paid vendor at the founder's risk, and D1 (a) plans to switch on the Ticketsasa and Quicket readers after a terms read, with no written permission. A reader will take the README line as policy. Fix: replace it with repo rule 1's words and a pointer to docs/product/08.
9. [low] ops/messages/partner-feeds/04-ticketer.md:16 (also 03:16, 03:5, 05:9, 05:15, 06:7, README.md:11) Small mismatches a partner or Nilay may trip on: 04 counts "each user who opens your ticket link" (a count of people, not clicks) and 03 says "monthly count" where the rest say "monthly total"; 05:15 offers credit with no link where the others offer "a link"; 05:9 "Your guide is one of the city's best lists" goes to any guide as if true; 03:5 is the only subject with no organisation name; 06 uses `[ORGANISATION NAME]` in the greeting and `[MALL NAME]` everywhere else for the same thing; README row 1 says "Ticket seller", the file says "ticketer". Fix: one wording for the click offer, "with a link" in 05, drop the flattery, one placeholder in 06.
10. [low] .handover/pex06-emails.md:15-27 The builder's checks could not catch any of the above. The check output is summarised, not pasted. The self-check tests each done line by grepping for the words "feed", "permission", "credit" and "tracked". "Known limits" does not mention the in-use claim, though the tone file it read forbids it. The three round-1 items (done line with tests, check output, self-check with limits) are all present in thin form, so no major for a missing one. Fix: paste raw output; add a self-check line per claim a partner will read as fact.
Tests: pass
Verdict: fix needed

## For the merge seat

- Tip reviewed: `origin/oracle/pex06-emails-mac` at 95b90247 (not moved). Base be34fb64.
- `origin/main` has moved to 7cf1cff0 since the base. `git merge-tree --write-tree origin/main origin/oracle/pex06-emails-mac` printed one tree id (824a2ee7fffbc5158d15008e72f31aba0425ae19) and no conflict: a clean merge.
- **Fix first, do not merge as it is.** Nothing here can harm the app (nine new Markdown files, nothing sends). The harm is on send: three majors would put an untrue claim, a wrong recipient line or an unclear consent ask in front of a partner. The fixes are wording only; about 30 minutes.
- After the fix, one targeted check of findings 1 to 3 is enough (decision 144, small task).

## Against the done line

| Part | Met? |
| --- | --- |
| 7 drafts | Met: 01 to 07 exist |
| Right mix: four ticketers, one listing guide, malls, culture centres | **Not met** for the ticketers: 03 is a venue, 04 a promoter (finding 2). Guide, malls and culture centres met |
| Each under 150 words | Met: 136, 138, 148, 143, 145, 143, 143 (whole file, headings and "Send to" line included) |
| Each asks for a feed or written permission | Met in words; the permission ask is unclear (finding 3) |
| Each offers credit and tracked clicks | Met in words; the monthly total is unbacked (finding 4) |
| Plain English | Met |
| Nothing is sent | Met: no script, no address, no tool; README sending rule says a person sends |
| README: index matches the files | Met (seven rows, seven files) |
| README: sending rule (a person sends, no tool) | Met |
| README: placeholders listed match those used | Met: `[ORGANISATION NAME]`, `[MALL NAME]`, `[PUBLIC CONTACT PAGE]`, `[SENDER NAME AND ROLE]` are the only four used, all listed |
| No email address, phone number, personal name, secret or AI vendor name | Met (greps below) |
| Hand-over claims: word counts, gate greps, "pushed" | Word counts match my recount exactly. The grep gates give no match when re-run. The branch on origin holds the finished hand-over |

Claims I checked and found backed: "We store facts and links only" and "never copy descriptions, captions or posters" (docs/product/16:15, 16:119, 16:219; docs/product/09:28); credit and a link on every event (plan/10:174 "via Mookh credit on every card"; docs/product/09:28 "Found on [source]"); hide within 24 hours as a rule (rule 1; docs/product/16:221-225), with the handling gap in finding 5.

## Tests run (in `../pex06-under-review` at 95b90247)

```
$ timeout 900 python3 ops/tools/opscheck.py validate
OK: 8 data files checked, 0 problem(s)

$ wc -w ops/messages/partner-feeds/0*.md   (README added by me)
 136 ops/messages/partner-feeds/01-ticketer.md
 138 ops/messages/partner-feeds/02-ticketer.md
 148 ops/messages/partner-feeds/03-ticketer.md
 143 ops/messages/partner-feeds/04-ticketer.md
 145 ops/messages/partner-feeds/05-listing-guide.md
 143 ops/messages/partner-feeds/06-malls.md
 143 ops/messages/partner-feeds/07-culture-centres.md
 337 ops/messages/partner-feeds/README.md

$ grep -r -n -E '@|\+?[0-9]{9,}' ops/messages/partner-feeds/
(no output: no match)

$ grep -r -i -n -E 'claude|anthropic|openai|haiku|sonnet|gpt' ops/messages/partner-feeds/
(no output: no match)

$ git merge-tree --write-tree origin/main origin/oracle/pex06-emails-mac
824a2ee7fffbc5158d15008e72f31aba0425ae19
```

`Tests: pass` by the brief's meaning: validate prints OK with 0 problems, every draft is under 150 words, the grep finds nothing. The tests do not test truth; the verdict rests on the findings.

## Not checked

- Kenyan law on unsolicited commercial email (finding 6 is a flag only).
- The real terms of use or contact routes of Ticketsasa, Mookh, Quicket or Hustlesasa. I read no partner site.
- Whether the link-out module on main can give a count per partner (I saw only that it is merged and not mounted).
- Whether a Plansy business mailbox exists yet. On 30 Nov STATUS.md said "there is no contact email yet"; the README's sending rule needs one.
- The builder's own brief: I could not see it, so "a definition of done with a test per edge case" is judged from the hand-over's self-check alone.
- No `pnpm` check, database test or GitHub Action was run (none is needed for Markdown, and the brief forbids them).

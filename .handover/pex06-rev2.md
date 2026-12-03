# Hand-over: pex06-rev2 (review round 2 of the partner email drafts)

Status: finished

Model and effort I ran as: fable (Fable 5.2), high.
Branch: `oracle/pex06-rev2-a1`. Committed, not pushed: the launch note says this session never pushes and the orchestrator reads the folder.

## What I did

Reviewed the fix diff `8de678ed..98ba6e01` on `oracle/pex06` (part fix1) against round 1's report, the plan files the fix hand-over cites, and the discovery code those plan lines describe. Report only. I fixed nothing, sent nothing and read no partner site.

## Result

Report: `.review/pex06-r2.md`. Round 2: 6 findings, 0 blockers, 2 majors, 2 minors, 2 lows. Tests: pass. **Verdict: fix needed.**

Round 1's three majors:

1. In-use claim: **fixed**. The approved line is word for word on line 9 of all seven.
2. Wrong recipients: **fixed**. 01 Ticketsasa, 02 Mookh, 03 Quicket, 04 Hustlesasa, each named in title, subject, greeting and credit, and in the README.
3. Unclear ask: **fixed as round 1 asked**, but two new faults sit in the same line 11 (below).

Round 1's minors 4 to 10: all fixed as asked.

New this round:

1. [major] "once a night" (six drafts, and README line 45) is not what the reader does. The re-check job fetches each event's page daily in the week before, every 3 hours on the day and hourly in the last 6 hours, and reads sold-out and cancelled status, which the draft does not list. No setting keeps one host to one read a night. A partner's yes would not cover what runs. Wording fix: ask for what the reader does.
2. [major] Draft 04 tells Hustlesasa "We will list your events only from a feed you send us." Promoter submissions and forwarded posters can bring a Hustlesasa event in with no feed. Wording fix: one sentence.
3. [minor] The README does not say what a "no" to reading, or no reply, means for the reader.
4. [minor] The click-total promise has no owner and no per-partner sum yet.
5. [low] The copied builder hand-over gives a model ID that contains the AI vendor's product name.
6. [low] "To:" in place of "Send to:", and no closing word after "Thank you" was cut.

## Files changed

- `.review/pex06-r2.md` (new)
- `.handover/pex06-rev2.md` (this file)

Nothing else. Commits: 43501d49 hand-over started; 6e5d7861 the report; then this hand-over.

## Tests run

All four of the brief's commands, output pasted in the report: `opscheck.py validate` OK with 0 problems; word counts 148, 149, 148, 138, 145, 143, 143; the address and number grep matches nothing; `grep -L` for the beta line prints nothing. No `pnpm` check, database test or GitHub Action.

## Self-check against the brief's done lines

- Each of round 1's three majors is marked with evidence: the report's "Round 1's majors" table.
- The four commands ran with pasted output: the report's "Tests run".
- Counts match: six numbered findings, 0 blockers, 2 majors; `Tests:` and `Verdict:` are there.
- Report and hand-over committed on this branch. Not pushed, by the launch note.

## Known limits

- I judged "once a night" against the code as it stands on this branch (`services/discovery/src/discovery/freshness.py`, `schedule.py`, `fetch.py`). I did not run the discovery service.
- Finding 2 rests on the plan's routes (submissions, posters) and on the code having no rule that drops an event with a Hustlesasa ticket link. I searched the discovery service for one and found only the fetch refusal.
- Not checked: Kenyan law on unsolicited email; any partner's site or terms; whether an emailed yes is the "written consent" Mookh's terms mean; whether a Plansy web address and a daily-read mailbox exist.

## What is left

A short wording fix for findings 1 and 2 (and the README lines of 3 and 4), then one targeted check of line 11 of each draft and the word counts.

## Founder said

Nothing. The founder typed nothing in this session.

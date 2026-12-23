# pexm-p1: two faults in the partner feed, before a partner source goes on

Run: pexm-p1-a1. Model: sonnet (Sonnet 5.6), effort medium.

Status: finished

## Founder said

Nothing.

## Note for the orchestrator

- At the very start, before any commit of mine, I ran `git merge --ff-only origin/main` (76cfb9e5c to 37f86d51f,
  the brief's "start from origin/main"). No merge commit. Your message not to merge main arrived after; I left it
  and merged nothing since. My own change is the commits after 37f86d51f.
- Nothing pushed, deployed or switched on. No migration. City config and source register not touched; the
  partner source stays off in every city.

## What main had

Neither fix. `.review/pl3-c3.md` findings 1, 2 and 5 were open.

## What changed

1. **Two events a person approved stay two.** Approving the second is remembered (`keep_apart`, and `told_apart`
   in the history for a listing no record of ours holds). Later runs do not merge them, and the writer does not
   attach one to the other's listing. "Merge" never records this. A removed or taken-down listing is still never
   brought back under a new ID.
2. **The console can publish the second one.** One listing per ticket link, so the card now leaves the link off
   when another listing holds it, and says so. Without this the console refused, and its edit form cannot clear a
   field.
3. **A moved time in a feed with no ids** (only the start differs, the last read no longer had the old one):
   "Merge" in the console, and `merged`, `approved` or `edited` on the command line, keep the one listing, show
   the new time and keep the old one in the history (`time_moved`), also on a listing a person had checked.
   A "same event" answer never lists something nobody had approved. Between two reads of one source the newer
   one wins.
4. **The queue card says why a person is asked** ("Why you are asked"): what disagrees, without record ids, and
   for a moved time what Merge and Reject do. Words quoted from titles or addresses no longer add reason codes.
5. `services/discovery/README.md`: how to answer a moved time. The old advice (remove the old listing by hand
   first) would leave neither showing.

## Done when

- **Each has a test that failed first.** Before the fix, `test_partner_answers.py`: `135 failed, 4 passed`
  (139 then). The 4 that passed guard things that already held. `queue-why.test.tsx` without the admin change:
  `2 failed | 1 passed (3)` (the one that passed: no reason, card unchanged). Three tests added after the fix, for
  gaps I found in my own change (same answer nobody approved, on two stores; ticket link left off the card), were
  not seen failing.
- **Passes three runs in a row of the same feed.** The tests read the same feed three times after the answer.
  On the final code the new discovery file also passed in three separate runs in a row: inside `676 passed`, then
  `142 passed`, `142 passed`. Admin: `16 passed (16)` three runs.
- **No existing matching test loosened.** No existing test file was edited. `test_event_matching.py` still prints
  `wrong merges 0 of 30; true merges 27 of 30`.

## Tests run

All through the heavy gate, on SQLite and a throwaway Postgres built from the migrations (dropped afterwards).

- Discovery, 15 files (the new one and those beside the changed code): `676 passed`. No full suite.
- Admin: `queue-why.test.tsx` and `lib.test.ts` `16 passed (16)`; admin typecheck and lint pass.

## Left

- No independent review yet.
- If a person removes the old listing and then approves the new time, neither shows (as before).
- A listing made by staff, which our record is only attached to, keeps its time: the writer never rewrites those.
- A new title, venue or address is not treated as a moved time. A move of more than 24 hours is not asked at all
  (as before).
- "Publish" (not Merge) in the console on a moved time makes a new listing without the link and hides the old
  one. Not tested.
- The console tests write the decision straight into the tables; they do not call `admin_queue_decide`.
- Other open minors from the review are untouched (one address worded two ways; non-Latin addresses).

## Lines for STATUS.md (not edited)

Under "22 Dec 2026: partner feed importer and event matching", replace the two "Before any partner source is
switched on" points and the last "Other open minors" sentence with:

> pexm p1: two events a person approved stay two on every later run, a moved time in a feed with no ids is shown
> and the old one kept in the history, and the queue card says why a person is asked. Not yet reviewed. The partner
> source stays off. Open minors: one address worded two ways goes to a person even at the same map point; some
> different addresses merge (non-Latin, one side only). See `.handover/pexm-p1.md`.

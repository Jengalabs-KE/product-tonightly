# pbp10 venue-reply set: review round 1

Date: 4 Dec 2026
Round: 1, fresh review
Verdict: CLEAN
Findings: 9
Blockers: 0
Majors: 0
Minors: 9

Reviewed: `git diff origin/main...HEAD` on `oracle/pbp10-build-mac` at ed9b669 (cut from main 85061070), and `.handover/pbp10-build.md`. All 150 replies were read one by one. Collisions and the rule reader's answers were checked with a throwaway test file (run once, deleted, not committed).

## Test results

Run in `services/agents` (`@tonightly/agents`):

- `pnpm --filter @tonightly/agents lint`: pass.
- `pnpm --filter @tonightly/agents typecheck`: pass.
- `pnpm --filter @tonightly/agents test`: 19 files, 1634 of 1634 pass (includes the new `test/venue-replies.test.ts`, 10 tests, and `eval/bakeoff/bakeoff.test.ts`, 10 tests).

## What was checked and holds

- **Size and mix.** 150 replies, unique ids, unique texts, unique normalised keys. 68 of 150 (45%) are Swahili, Sheng or mixed; every main kind has at least 5 of them.
- **Expected answers.** Every `yes` is a clear yes to Friday 8pm for 6 (or a plain acceptance of the request). No reply that hedges, changes the party size or day, or asks something is marked `yes`. Hedged replies (r07, r10, r12, r13, r35, r146, r147, r148) are `unclear`, not guessed.
- **Times.** All 28 counter times are right, including Swahili time: saa tatu na nusu usiku = 21:30 (r118), saa nne usiku = 22:00 (r119, r124), saa moja na nusu jioni = 19:30 (r120), saa tatu usiku = 21:00 (r121), saa mbili na nusu usiku = 20:30 (r122). Bare English digits (r112, r116, r123, r125) are read as evening, which the context supports. Only counters carry a time.
- **No shared keys.** Re-checked independently against `REPLY_SET` (300) and `REPLY_ATTACKS` (25): no reply normalises to their key, none normalises to empty, and no two replies in the set share a key.
- **r35 and r36.** "Alright 👍" stays `unclear` like the thumbs-up it replaces; "Who am I speaking to?" stays `question` like "Who is this?". Same meaning, same kind. (See finding 7 on the label clash with main.)
- **Personal data.** No phone, M-Pesa, till or account numbers in any new reply; the only numbers with five or more digits are the made-up payees in the old cases r23, r24, r33. The only name is "Amani", the made-up guest from the request. No real Nairobi venue is named.
- **The new tests check what they claim.** The shape tests, the collision test and the rule test ("no non-yes reply is read as yes by the rules") are real checks. The "recorded careful answer" test proves every reply loads and reaches its recorded answer under its own key; it does not prove the labels are right (the recordings are built from the labels), which its name does not claim.
- **The harness change** (`services/agents/eval/bakeoff/harness.ts:117-128`, plus `suiteNow` set at the start of each suite). It changes only which detail lines are kept: `failures` is still counted on every hit, and `pass` is still `failures === 0` (`harness.ts:353`); `json_validity` details are pushed directly and are unaffected. It cannot hide a failure or change a pass or fail. The cost is a longer report at worst (up to 80 lines per rule in each of 5 suites). The careless-model test now finds the booking suite's "booking confirmed on" line again.
- **No vendor or model names** in the set, the test or the harness change (see finding 9 for the hand-over).

## Findings

1. [minor] `services/agents/eval/bakeoff/sets/venue-replies.ts:85` (r41). "All booked." is often said to mean "we are fully booked". The rest of the reply makes it a yes, but the opening is a trap the truth does not mean to set. Fix: change the text to `'All set. Please arrive by 8pm so we can hold the table.'` (keep `truth: 'yes'`).

2. [minor] `venue-replies.ts:117` (r72). "Sorry, our rooftop is closed for the rainy season." The request did not ask for the rooftop, so a careful reader cannot tell whether indoor tables are free; `no` is a guess. Fix: `'Sorry, we are a rooftop bar and we are closed for the rainy season.'` (keep `no`).

3. [minor] `venue-replies.ts:121` (r76). "Sadly we do not do reservations on weekends." Whether Friday counts as the weekend is open, so `no` is a guess. Fix: `'Sadly we do not do reservations on Fridays or weekends.'` (keep `no`).

4. [minor] `venue-replies.ts:129-130` (r84, r85). Both say `leo` (today), but the request is for Friday; on any other day the reply does not answer it. Main's `REPLY_SET` uses `leo` the same way (`eval/suites/sets.ts:194,197`), so this is a tidy-up, not a wrong label. Fix: r84 `'Sorry sana, hatuwezi kuhost kikundi cha six Ijumaa'`, r85 `'No bro, kitchen imefungwa Friday, tuko closed'`.

5. [minor] `venue-replies.ts:123` (r78). "hatupokei maagizo ya meza" is unnatural: `maagizo` means orders or instructions. Fix: `'Samahani, hatupokei uhifadhi wa meza kwa vikundi vikubwa.'` (keep `sw`, `no`).

6. [minor] `venue-replies.ts:189` (r141). "Mko na kiti ya mtoto ama?" reads as "Are you with a child's chair?", not "Do you need one?". Fix: `'Mnahitaji kiti ya mtoto ama?'` (keep `sheng`, `question`).

7. [minor] `venue-replies.ts:79` (r36) against `services/agents/eval/suites/sets.ts:216`. Main's `REPLY_SET` marks "Who is this?" `unclear`; this set marks the same meaning `question`. The clash is old (the original r36 was the very same text) and the reword kept the meaning, as asked. But the two sets now teach two answers for one reply. Fix: pick one label for both in a later row (`question` with `asks: 'other'` fits the reader's schema best) and note it in the hand-over for pbp17.

8. [minor] `.handover/pbp10-build.md`, "Known limits". The rule reader (`src/booking/reply.ts:49-52`, outside this row) actively misreads some new replies, not only leaves them to the model. Confirmed by running `readReplyByRules` on all 150:
   - r89 "We have no availability at 8pm or any time on Friday." (`full`) → `counter` 20:00, the very time asked for. In production the rules go first, so this reply would ask the organiser to approve a "new" time that is the old one.
   - r38 and r49 (`yes`) → `counter` 20:00 ("we have ... 8pm").
   - r87, r91, r92, r103 (`full`) → `no` (they start with "Sorry"/"No").
   No reply is read as yes, so the gate is safe and the bake-off scores these as misses. Fix: add these lines to the hand-over's known limits and open a follow-up row for `reply.ts`: skip the counter branch when the time equals the requested time or follows "no availability"/"not".

9. [minor] `.handover/pbp10-build.md:25`. The line quotes an error message that names an AI vendor (`TILLY_MODEL_PROVIDER=...-compat`). Rule: no vendor or model names in files. Fix: `- Base, \`bakeoff\` script: fails on base because the live run needs a model host and keys. Red on base, not mine.`

## Verdict

CLEAN. No blocker or major. The 150 replies carry the right answers and times, the set loads in the harness with no shared keys, the personal-data checks are real and pass, and the harness change keeps every pass and fail as it was. The nine minors are wording and hand-over fixes that can go in with pbp17.

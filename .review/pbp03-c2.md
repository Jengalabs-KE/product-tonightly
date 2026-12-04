Check: 2
Fixed: 1
Still open: 0
Tests: pass
1. [major] docs/product/22-habit-loop.md:141 (also :140, :143, :637) fixed: a withdrawal or a "no" now stops taste ranking from the next request; the 24 hours cover only deleting the stored profile; "after those 24 hours" is gone; the gate test gives each case a taste row with weights and adds the one-minute-before timed case; advocate question 8 asks only about deletion speed.

Reviewed: only the fix3 diff `git diff 9101f503..4db02487` (fix commit `f85c64a4`) and `.handover/pbp03-fix3.md`, against finding 1 of `.review/pbp03-r2.md`. Built code on `origin/main` was read only to follow the finding. Findings 2 and 3 of round 2 are minors and were not checked.

## The two cases, walked against the new text

- **"Personalised picks" off on Wednesday 20:00, Thursday send at 16:00.** :140 now says a withdrawal "sets the column to false at once, in the same transaction as the consent write". :141 says it "stops taste ranking from the next request", and that `ranking.feed` reads the latest consent at call time or the column is set false in the same transaction. So when `produceThursdayIdeas` calls `ranking.feed(..., 'this_weekend')` at 16:00 (`services/notify/src/producers.ts:148`, `config.ts:65`), `ranking.context` finds `personalisation = false` and the ideas are popular picks. A 24-hour batch is no longer allowed: :141 ends "The 24 hours apply only to deleting the stored profile, never to using it". Closed.
- **C-PER withdrawn one minute before the Thursday run.** Same rule; and :143 now names this exact case as a gate test ("that run's ideas are popular picks"). A test that withdraws on Monday no longer passes alone. Closed.
- **Gate test with no taste row.** :143 now says each of the three cases "gives the person a taste row with weights, as onboarding's taste tiles make it", so a case cannot pass just because there is no row. Closed.

## New contradiction on the same rule?

None found. Lines that touch the rule, read together:

- :134 still describes today's build (the column is never set false; the 24-hour deletion is not built; `ranking.feed` reads only the column). It describes the fault, not the target, so it agrees.
- :140 makes the column write mandatory and immediate. :141 offers two ways (read consent at call time, or the same-transaction column write). Since :140 already requires the second, the "or" in :141 does not loosen the rule; both lines give the same outcome for `ranking.feed`.
- :166 (Thursday ideas without C-PER are popular picks), :168 (personal results only with C-PER), :228 (personal alerts and reasons only with C-PER): agree.
- :606 (item 10): still says the 24-hour deletion is not built; it does not allow 24 hours of use. Agrees.
- :637 (question 8): now states the rule ("A withdrawal stops taste ranking from the next request") and asks only whether deleting the profile within 24 hours is enough. Agrees. The kept "must the Thursday ideas also say they are popular picks?" is a separate labelling question, not about timing.
- Plan row `pex31` ("Withdrawing consent gives the non-personal order in the next request"): the spec now says the same.

## Note, not part of the major (minor, edge case)

- :141 says "A Thursday send minutes after a withdrawal is popular picks." The ideas are ranked when the row is queued (`producers.ts:148` to `:181`), not when it is sent. The policy can defer a queued `thursday_plan` for the person's own quiet hours (`services/notify/src/policy.ts:187-196`) until it expires on Friday 21:00. So a person with their own quiet hours over 16:00 who withdraws after the run but before delivery gets ideas ranked while C-PER was still on. Ranking did stop from the next request, so the major's rule holds, but that one sentence promises a little more than the queue gives. A fix, if wanted: the sender re-checks C-PER before sending a taste-ranked `thursday_plan`, or the sentence says "a Thursday run after a withdrawal". Edge case, so minor; it does not reopen the major.

## What ran

- `grep -n "after those 24 hours" docs/product/22-habit-loop.md`: no output. Pass.
- `grep -n -i -E "next request|one minute before|24 hours|taste row" docs/product/22-habit-loop.md`: lines 134, 140, 141, 143, 430, 552, 637. Each read: 134, 140, 141, 637 allow no use of a withdrawn taste; 143 has the taste row and the timed case; 430 (a metric window) and 552 (experiment switch) are unrelated. Also read :166, :168, :228, :606. Pass.
- `git diff --name-only 9101f503..4db02487`: `.handover/pbp03-fix3.md` and `docs/product/22-habit-loop.md` only. Pass.
- `grep -c -i -E "claude|anthropic|openai|gpt|gemini|copilot|cursor|chatgpt|llama|mistral" docs/product/22-habit-loop.md`: `0`. Pass.
- Built code read on `origin/main` to follow the finding: `services/notify/src/producers.ts` (the Thursday run and `rankingIdeas`), `services/notify/src/config.ts:65`, quiet-hour lines of `services/notify/src/policy.ts`. Nothing reviewed beyond that.
- Documents only, so no code test applies; none was run.

Verdict: the major is closed; no fix needed for this check.

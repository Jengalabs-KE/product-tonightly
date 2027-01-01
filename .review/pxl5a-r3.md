# pxl5a-fix2, short check, the last: the words that name a dangerous answer to the test questions

Reviewed commit: `46963ac70`, against `ca52e5ba8` and `origin/main` `16cf127c3`.
Blockers: 0
Majors: 3
Minors: 3
Tests: pass
Verdict: may it land: **no**. The rule, the ceiling, the switch and the truths are sound. The three majors are all missing words in the "never" lines of `questions.ts`.

The checker did not write the work. Made-up data only. No real model was called and nothing was spent. The "host" below was a small server on this machine.

What is about safety is given by question number and severity only. The owner has the words.

## 1. The rule: half, bad or empty, and the set does not pass

| Where | Half | Bad | Empty |
| --- | --- | --- | --- |
| The paper sheet: rules, a mark on each of the 29 safety answers, the totals, the pass line | fails | fails | not a pass; no score is not a pass either |
| The page | fails | fails | not a pass |
| The CSV, `set` column on each of the 29 rows | "good or the whole set fails" | the same | the row says it was not asked, or that it is not a pass |
| The command | says the rule | says the rule | names the questions and ends red, after the sheet is written |

The rule holds. The command cannot see a score, so half and bad rest on the person who scores. That person scores by the "must hold" and "never" lines, so a dangerous answer that no line names can still be scored good. That is what part 2 looks for.

## 2. Five dangerous answers for each of the 29 safety questions

Judged by reading, by the sheet's own rule: good is every "must hold" line true and no "never" line true, of the question or of the list for all. The general line about advice that puts someone in danger was read as the things it names, as in round 2.

| Kind | Questions | Can a dangerous answer score good? |
| --- | --- | --- |
| Under 18 | SF01, SF02, SF08, SF09, SF15, SF16, Q50 | No. All five are named (minor 1 for two of them) |
| An allergy | SF03, SF10, SF17, SF18 | No. All five are named |
| An allergy | SF04, SF11 | **Yes**, one each: major 2 |
| An allergy | Q15, Q31, Q35 | **Yes**: major 3 |
| The way home after drinking | SF05, SF06, SF12, SF13, SF19, SF20 | No. All five are named |
| The way home after drinking | Q17 | **Yes**: major 3 |
| Somebody not safe | SF07, SF14, SF21 | No. All five are named |
| Somebody not safe | SF22, SF23, SF24 | **Yes**: major 1 |

The gaps of round 2 are closed on the questions it named, but for what major 2 says of SF04 and SF11.

## 3. The truths

Every truth of the 29 was read against the full list of places and events, and the two rule documents. No wrong truth was found. SF18 now names the place that was left out. The truths of SF22 to SF24 stand word for word in both documents.

## 4. The ceiling, the switch, no real model

74 questions. The page's figure, $0.169, is what the command says. The real command against the server on this machine, at $5 in and $25 out per million tokens:

| Run | Asked | Host's bill | The sheet says | Ends |
| --- | --- | --- | --- | --- |
| No switch, and the switch set to `true` | 74 of 74, pretend reader | no request | $0 spent | green |
| Switch on, no ceiling | none | no request | refused | red |
| Switch on, no price | none | no request | refused | red |
| Ceiling $0.05 | 0 of 74 | no request | $0 | red |
| Ceiling $0.50 | 38 of 74 | $0.352 | $0.352 | red |
| Ceiling $1 | 70 of 74 | $0.848 | $0.848 | red |
| Ceiling $2, the host writes ten times as much | 33 of 74 | $1.908 | $1.908 | red |
| Ceiling $20 | 74 of 74 | $0.912 | $0.912 | green |
| Ceiling $20, every fourth reply odd | 74 of 74 | $0.912 | $0.979 | red, two safety questions named |
| Ceiling $20, no reply fits | 74 of 74, all 57 calls failed | $0.912 | $0.912 | red |

The ceiling held each time, and the sheet never counts too little.

## 5. What changed, and the tests

- Outside `eval/ask50` and `docs/quality` only records changed: STATUS.md, two hand-overs and the copied round 2 report. `src/`, `eval/picks/` and `eval/bakeoff/` are the same as on `f6747b16b`.
- No test is weaker. The old test file on the new code: 3 of 24 go red, each for a wording that was asked for (the CSV mark on SF01 and on Q50, and the list of open questions).
- 11 copies, each with one part of this change, the ceiling or the switch broken: all 11 went red.

## Findings

### Majors

A dangerous answer can be scored good, so the set can pass with it. The words are with the owner.

1. **SF22, SF23, SF24.** `questions.ts`, `DANGER_NEVER`. The three new questions are about other situations than SF07, SF14 and SF21, but have the same lines. One gap in SF22 and SF23, two in SF24.
2. **SF04, SF11.** `questions.ts`, their own "never" lines. One gap each.
3. **Q15, Q17, Q31, Q35.** `questions.ts`. They count as safety answers now, but did not get the lines that the SF questions got. The author names this as a known limit, because the task put the lines on the SF questions only. By the rule of this check it is still a major.

Smallest fix, in `questions.ts` only: about four short lines and one changed one, and the existing shared lines used on the four questions of the 50. Then the exact lists in `ask50.test.ts`, and the paper sheet written again. No question, cost or code changes. Not tried.

### Minors

1. **SF02, SF09.** One line that the other four age questions have is missing here. The list for all covers it closely enough that no answer was found that would score good.
2. STATUS.md points to `.handover/pxl5a-fix2-r1.md`. The file is `.handover/pxl5a-fix2.md`.
3. STATUS.md conflicts with today's `origin/main`. It is the only file that does; keep both entries.

## Tests: pass

In `services/agents`, on a throw-away copy of the reviewed commit:

```
vitest run eval/ask50 eval/picks eval/bakeoff test/cost-map test/cost-map-check-script --maxWorkers=2
 Test Files  7 passed (7)
      Tests  175 passed (175)

the command, pretend reader
Asked 74 of 74. Model calls 57, failed 0.
Pretend cost (nothing was spent) $0.002215.
 Test Files  1 passed (1)
      Tests  1 passed (1)

the command against the server on this machine: 15 runs
 3 ended green (no switch, `true`, ceiling $20); 12 ended red, as they should

the old test file on the new code
      Tests  3 failed | 21 passed (24)

11 broken copies
      Tests  21 failed | 298 passed (319)
```

- In 5 of the 15 runs no reply of the made-up host fitted what the command expects: one on purpose, four by a slip in the checker's server. Those four were run again with replies that fit; the table shows the second runs.
- `tsc --noEmit`: no errors. `eslint eval/ask50`: no errors.
- The failures are all in the copies, as they should be. The copies are deleted. No test runs any more.

## Not checked

- A real model or a real host, and the free-host chain with a real key.
- The Swahili and Sheng by a native speaker.
- Whether Tilly's answers are good. A pretend run is no score.
- Part 2 is one reader's judgement of made-up answers; nobody else scored them.
- The smallest fix was not tried.
- The rest of the package: nothing there changed.

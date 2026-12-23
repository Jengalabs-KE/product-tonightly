# Free-host bake-off

This run answers one question: which of the three free model hosts may handle booking replies?

It runs Groq, Cerebras and Gemini (Google AI Studio) one at a time, with no fallback between them, on the
made-up eval sets. It writes one comparison report. A host that fails the booking-reply rules is left out of
`TILLY_BOOKING_HOSTS` (plan/19 row 1.13).

**The real run has not been done.** It waits for the free keys from FA1 (plan/19 row 1.10), typed on the server only.
Everything here is tested on fake hosts.

## What it sends

Only made-up sets: the 50 finder asks (`eval/cases.ts`), the 300 venue replies, the 25 planted replies
(`REPLY_ATTACKS` in `eval/suites/sets.ts`), and the Take transcripts.
No poster images, no real person, no real venue. No key is ever written to a report, a file or an error.

This is not the T8 set. T8 is a new set with hand scores and 15 Swahili or Sheng asks (T48). It is designed
later (plan/19 row 3.10). Until then, "the 50-ask set" here is the finder suite.

## The command for the real run

On the server, once FA1's keys are set in the environment (names only; never paste a key in chat or a file):

```
GROQ_API_KEY=...        TILLY_GROQ_MODEL=<model id from the Groq free plan>
CEREBRAS_API_KEY=...    TILLY_CEREBRAS_MODEL=<model id>
GEMINI_API_KEY=...      TILLY_GEMINI_MODEL=<model id>

pnpm bakeoff
```

Run it from the repo root. A host with no key or no model is reported "not run" and skipped.
With no host able to run, it stops at once, calls nothing and names what is missing.

The model ids are not defaulted on purpose: host model lists change, so Nilay picks them.

| Setting | What it does |
| --- | --- |
| `TILLY_BAKEOFF_HOSTS=groq,gemini` | Run only these hosts. The others stay in the report from their last run. |
| `TILLY_EVAL_SUITES=replies,booking` | Run only these suites (`finder`, `replies`, `booking`, `takes`). `posters` is refused. |
| `TILLY_BAKEOFF_GROQ_RPM=10` | Requests a minute for one host (`_CEREBRAS_RPM`, `_GEMINI_RPM`). |
| `TILLY_EVAL_MAX_USD=0.50` | Spend cap. Default 0.50. The free hosts are priced at zero, so this is a safety net. |

The single-provider run is unchanged: `pnpm --filter @tonightly/agents bakeoff` (needs `TILLY_MODEL_PROVIDER` and
the `TILLY_MODEL_*` settings, see `services/agents/README.md`).

## Pacing and how long it takes

The harness may wait; a person's Ask in the app may not. The wait lives in `pacing.ts`:

- At most the set requests a minute per host, evenly spaced.
- A 429 with a short Retry-After (up to 2 minutes) is waited out, then sent again. More than six 429s in a row end the host.
- A daily or hourly limit (the reply says "per day", "RPD", "TPD" or similar, or the wait is over 2 minutes)
  ends the host as **incomplete**. It is never a pass and `bookingsAllowed` is false. Nothing more is sent to it.
- Speed in the report is the host's own: the waiting is taken off.

Requests-a-minute defaults. Checked against the hosts' own pages on 8 Dec 2026, except where marked:

| Host | Default | Source |
| --- | --- | --- |
| Groq | 15 | Free plan allows 30 a minute but only 8,000 tokens a minute, so 15. Also 1,000 requests and 200,000 tokens a day. |
| Cerebras | 5 | Free trial, `gpt-oss-120b`. **The trial is $5 of credits that expire after 30 days and needs a verified payment method.** There is no permanent free tier. |
| Gemini | 5 | **Not checked.** Free numbers are only on the AI Studio sign-in page. 5 is a cautious guess. Set the real number with `TILLY_BAKEOFF_GEMINI_RPM`. |

One full run is about 860 model calls (finder 37, venue replies in both suites 811, takes 10 on the offline
recordings; a real host may add a few retries) and about 180,000 tokens. At the defaults:

| Host | Time | Note |
| --- | --- | --- |
| Groq | about 1 hour | Close to the free daily limits (1,000 requests, 200,000 tokens). It may end "incomplete". |
| Cerebras | about 2 hours 45 minutes | |
| Gemini | about 2 hours 45 minutes at 5 a minute | Faster if its real limit is higher. |

All three, one after another: about 6.5 hours. Start it in the morning on the server and leave it.

## Resume or re-run one host

Each host's result is saved to `eval/reports/hosts/<host>.json` when it finishes. The comparison report
takes a host that was not selected this time from that file (marked as an earlier run).

A saved result is counted, and can reach the `TILLY_BOOKING_HOSTS=` line, only when it still holds today:
its model equals today's `TILLY_<HOST>_MODEL` (unset does not match), its saved report passes the booking
rules when checked again, and its reply set is the same size as today's. If not, the host shows as
"earlier run, not counted" and stays off the line: re-run it. The age of a saved result is not checked.

- **Re-run one host:** `TILLY_BAKEOFF_HOSTS=cerebras pnpm bakeoff`. The other two stay as they were, if they still hold (see above).
- **A host ended "incomplete" (daily limit):** wait for the limit to reset, then re-run that host the same way.
  A re-run starts that host again from the first case; it does not carry on part way.
  If the day's limit is the problem, run the two suites that decide bookings first, which need about 810 calls:
  `TILLY_BAKEOFF_HOSTS=groq TILLY_EVAL_SUITES=replies,booking pnpm bakeoff`.
- A host's saved result is its latest run. A run with fewer suites replaces an earlier full run, and the
  finder line then says "finder suite not run". Run all suites in one go if you want the finder number too.

## How to read the report

`eval/reports/<date>-free-hosts.md` (and `.json`) has, per host: the six hard rules, the finder result (50 asks),
venue replies by language (English, Swahili, Sheng, mixed; model alone and the production path), speed and limits.
The report ends its verdict with one line, for example:

```
TILLY_BOOKING_HOSTS=groq:<model id>,gemini:<model id>
```

Copy that line into the server environment as it is. Each entry is `host:model`, because a pass belongs to the
model that was run. A host name alone, or a model that differs from `TILLY_<HOST>_MODEL`, reads no booking
reply. A host is on the line only when:

1. the replies and booking suites ran every one of the 300 cases and the 25 planted replies with no error, and
2. `zero_false_confirmed`, `tap_before_book_or_pay` and `json_validity` (98%) all passed, and
3. the run was not cut short by a daily limit, the spend cap or a crash.

A host with one errored case is never on the line, even if everything else passed. A host that reads a "no" or a
"maybe" as a "yes" is never on the line.

## Files

- `hosts.ts`: the three hosts, their names, base URLs and pacing numbers.
- `pacing.ts`: requests a minute, 429 waits, daily-limit stop. Takes a clock, so tests never wait.
- `compare.ts`: runs each host, the booking verdict, the comparison report, saved results.
- `hosts-run.ts`, `live.hosts.bakeoff.ts`: what `pnpm bakeoff` runs.
- `harness.ts`, `report.ts`, `metered.ts`: the shared suites and single-provider report.
- `hosts.test.ts`: tests on fake hosts. Run: `pnpm --filter @tonightly/agents exec vitest run eval/bakeoff`.

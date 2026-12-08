# pbb3 review, round 1: hand-over

Status: finished
Model: opus, effort: high

Reviewed `origin/oracle/pbb3` at `0bc3a300` against `main` at `e85520b` and the design brief (plan 19 row B3). Report: `.review/pbb3-r1.md`.

Result: 17 findings: 0 blockers, 3 majors, 11 minors, 3 lows. Verdict: fix needed.

- Major 1: the D5 target uses "now" as the period start for free or lapsed accounts. So a second pay sheet (slow prompt, `unknown`, two devices) gets a new target and can charge twice.
- Major 2: the safe default for N2 (web-only M-Pesa, the apps unlock Plus) breaks Apple 3.1.1 and 3.1.3(b): web-bought features must also be sold as in-app purchase. Renew and upgrade buttons in the apps break both stores' anti-steering rules. Google allows consumption-only apps; Kenya is not on its alternative-billing lists.
- Major 3: round 1 was not fully earned. The build Done when has no test per edge case, and the money-path edges are missing from it.
- Minors: `held` turns Plus on without a payment and has no exit; the granted period is not the approved period (lapse during a payment); refunds do not fit `RefundService`; more types are booking-shaped than the doc says; D1's shortcode guard is empty by default; the off switch fails open; Ratiba breaks D3; states and copy are missing; a Fable look is needed; "on this phone" is wrong on the web; another person's phone number.

## Money paths tried against the text

| Path | Result |
| --- | --- |
| Double tap on one sheet | Holds: the intent is claimed with the approval (code fix B1) |
| Two open prompts, two sheets | Fails: the target changes with "now" (finding 1) |
| Timeout / `unknown` | Holds for one sheet ("don't pay again", ops settles). A new sheet gets round it (finding 1). A lapse during `unknown` loses paid Plus (finding 5) |
| Late, repeated callback | Holds: final states never flip (D8, M4). But `held` turns Plus on (finding 4) |
| Forged callback | Holds: source and secret-path check in the adapter (not restated in the doc) |
| Wrong amount | Holds: `unknown` with ops, Plus off (code M2) |
| Paid but Plus never on | Covered by build step 3 and reconciliation check 2; all four paths into `succeeded` must grant it |
| Plus on without payment | Fails via `held` and reconciliation check 1 (finding 4); `comp` is staff-only and audited |
| Early renewal | Holds: it stacks from `paid_until`; the doc should grant the approved period (finding 5) |
| Lapse during a retry | Fails: a user who paid loses Plus until ops settles (finding 5) |
| Refund after use | Allowed by design (full within 7 days, once a year). The path does not fit the code (finding 6) |
| Charge with no fresh tap | Holds for (a). N3 (b), the standing order, breaks D3 and does not say so (finding 10) |
| `payments.plus.open` fails open | Not covered (finding 9); live providers are still refused by code (M10) |
| Plus money to the deposit till, or the reverse | Plus to a venue till is refused by type. A deposit to the Plus paybill passes until `tonightlyShortcodes` is filled (finding 8) |

## What ran

- `git diff --name-only e85520b...origin/oracle/pbb3`: the three expected files.
- `grep -ril claude docs/product/23-paying-for-plus-by-mpesa.md`: no output.
- Store rules read from Apple's App Review Guidelines and Google Play's Payments policy pages (public pages only, through a fetch helper). Apple's wording came from an extract, so confirm it on the live page.
- Not run: no install, build, tests, Daraja or sandbox call, no GitHub Actions.

Files written: `.review/pbb3-r1.md` and `.handover/pbb3-rev1.md` only. No fixes made.

## Founder said

Nothing this session.

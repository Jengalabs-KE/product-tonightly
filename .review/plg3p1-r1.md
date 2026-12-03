# plg3p1, review round 1

Reviewed: `git diff origin/main...origin/oracle/plg3p1`, tip `2a4b7dbd` (main at `0d35a481`). Reviewer ran as opus,
high, on a Mac seat; a fresh session that did not write the code. Report only.

```
Round: 1
Findings: 4
Blockers: 0
Majors: 0
1. [minor] packages/analytics/src/plan.ts:155 Mark B8 is "median capped messages per reachable friend per plan" (plan/12 line 764), but no event carries the number of reachable friends, so the events alone count capped messages per plan, not per reachable friend. plan/12 line 773 also lists "reachable friends per plan" as recorded. The part's own event list left it out, so the builder followed the spec; the gap is real for the pilot go/no-go. Fix: add a `reachable` int to `plan_shared` (or a separate server event when reach is known) in a tracking-plan change, or write down that the warehouse joins `plan_members`/`plan_guests` for it, and give it to plg3p2.
2. [minor] packages/analytics/src/plan.ts:156 Mark B4 is "`create_to_share_ms`, taps and steps" (target "4 steps"); no property records steps. Fix: add `create_to_share_steps` int, or record in plan/12 that Simple mode is 4 steps by construction and B4 counts only time and taps.
3. [minor] packages/analytics/src/plan.ts:154 `create_to_share_ms` is an int, and ints stop at 1,000,000 (16.7 minutes) in `validate.ts:25` and the database's `event_prop_ok`. An organiser who creates a plan and shares it later sends a larger number, and the whole `plan_shared` event is refused, which also loses the start of mark B2 for that plan. The builder says so and puts the cap on plg3p2. Fix: carry seconds (`create_to_share_s`; 1,000,000 s is 11 days), or make the 999999 clamp a named rule with a test in plg3p2's brief.
4. [minor] supabase/migrations/20261130120000_b32_warehouse.sql:285 (unchanged, now reached by new client events) `track_events` keeps any `plan_id` that names a real plan, whoever sends it. The three new client events (`link_opened`, `taps_to_in`, `organiser_taps_total`) feed marks B3 and the organiser's taps, so any signed-in phone (or the guest page) can send them for a plan it is not in and move another plan's numbers. Forged input, not normal use. Fix: in plg3p2 or the warehouse view, count a client pilot event only when its pseudo user is a member or guest of that plan (and `organiser_taps_total` only from the organiser).
Tests: pass
Verdict: minors only
```

## Round 1 earned (decision 144 (6))

Yes. The parts plan section "plg3p1" has a test per rule; the build hand-over pastes typecheck, lint and the package
tests (101 of 102, the one known `buzz_label_shown` failure shown to fail the same way without the change), a
self-check and known limits, and says plainly that the two pgTAP files were not run.

## What was checked

- Goal met: the nine events of the parts plan are in `plan.ts` and in the new migration, with the right `from`
  (six server, three client). `plan_locked.how` keeps the four old words and adds the eight group-loop words; they match
  the database's `plans.lock_reason` and `plan_results.locked_how` checks in `20261204130000_g2_01_group_loop.sql`
  (lines 26, 360). `mode`, `shape` and guest `kind` match the database checks (lines 17, 19, 108).
- Nothing extra: `contract.ts` is not changed (the parts plan named it; `ClientEventName` is built from the plan, so no
  change is needed). No notification type added.
- Migration: newest on `main` before it is `20261205130000_plfeeds_event_collections.sql`, so `20261205140000` sorts
  last. No older migration is edited. Against the previous plan block (`20261130120000_b32_warehouse.sql`) it only
  adds the nine names: no event dropped, and `tracked_screens()` is identical. `create or replace` keeps the grants.
- No name or free text can get in: every new property is an enum, a bool or an int; `first_friend_reply`,
  `plan_happened`, `plan_expired` and `link_opened` take no properties; `validate.test.ts` refuses a typed mode, a name
  as `kind`, a title, a phone, text and extra props.
- A server event from a client: the six new server events are `from: server`, and the existing check refuses them from
  a phone (`server_only`), tested in `validate.test.ts` and written in the pgTAP file.
- Which of B1 to B8 the events can count per plan: B1 (with `plan_locked.how` and `first_friend_reply`), B2, B3, B5
  (from `first_friend_reply`, `vote_cast`, `guest_joined`), B6 (existing `booking_confirmed.route`) and B7 yes; B4 in
  part (finding 2); B8 in part (finding 1).
- Rules: no secrets, personal data or hard-coded paths; no workflow files; nothing on `main`.

## Tests

See `.handover/plg3p1-rev1.md` for the count lines.

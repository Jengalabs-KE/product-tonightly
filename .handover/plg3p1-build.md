Status: finished
Model and effort I ran as: sonnet, high
What I did: Added nine pilot events to the tracking plan (six from the server, three from the apps) and the group loop's lock reasons to `plan_locked.how`.
The new migration holds the whole generated plan block; tests cover plan, validation and the database function.
`contract.ts` left unchanged: `ClientEventName` is built from the plan, and `TrackedEvent` already carries `plan_id`.
Files changed:
- packages/analytics/src/plan.ts
- packages/analytics/test/plan.test.ts
- packages/analytics/test/validate.test.ts
- supabase/migrations/20261205140000_g3_01_pilot_events.sql (new)
- supabase/tests/g3_pilot_events_test.sql (new)
- .handover/plg3p1-build.md
Wiring files touched: supabase/migrations/20261205140000_g3_01_pilot_events.sql (replaces `private.tracking_plan()` and `private.tracked_screens()`; no older migration edited, no screen added)
Tests run and result:
- `pnpm install --frozen-lockfile`: packages installed, then pnpm stopped with ERR_PNPM_IGNORED_BUILDS (esbuild and sharp build scripts are not approved). The tools needed here (tsx, vitest, tsc, eslint) all run.
- `pnpm --filter @tonightly/analytics typecheck`: pass (tsc --noEmit, no output).
- `pnpm --filter @tonightly/analytics lint`: pass (eslint ., no output).
- `pnpm --filter @tonightly/analytics test`: 101 passed, 1 failed (102). The one failure is the known "covers every event named in docs/product/18" (missing buzz_label_shown).
- Same test without my change (changes stashed): 41 passed, 1 failed (42), the same "missing buzz_label_shown" failure. So the failure is not mine, and I did not fix it.
- `plan.test.ts` "the newest migration that sets the plan holds exactly this plan": pass (the newest migration holding the block is now `20261205140000_g3_01_pilot_events.sql`).
- `supabase/tests/g3_pilot_events_test.sql`: NOT RUN. The cloud box has Postgres 16 files but no pgTAP, PostGIS or pgvector, no Supabase auth schema, and the throwaway cluster would not start for a non-root user in the time box. Written in the style of `b32_warehouse_test.sql`; it needs the server with Docker.
- `supabase/tests/b32_warehouse_test.sql`: NOT RUN, same reason. My change does not touch what it checks: it counts no events by name, and the plan view is built from the function. Run it on the server beside the new test.
Self-check against the brief:
- Each new event and its properties is accepted with the right `from` (server or client): true. `validate.test.ts` "pilot events": every server event passes as server and is refused as `server_only` from a phone; the three client events pass from both.
- A name, free text or an unknown property on a new event is refused: true. Same file: a typed mode, a name as `kind`, a title, a phone, a text, a place name, extra props on each event all give `bad_property` or `unknown_property`; missing required props give `missing_property`.
- `plan_locked` accepts every new lock reason and still accepts the old four: true. Test "plan_locked takes every lock reason ..." loops over all 11 words and refuses `tilly_pick`, `Early_Agree` and others.
- The newest migration holds exactly the plan in `plan.ts`: true. The existing `plan.test.ts` test passes against the new file (the block was printed by `plan:sql` and copied unchanged).
- `private.track_events` accepts the new events, refuses unknown properties and refuses a server event sent by a client: written in `g3_pilot_events_test.sql` (sections 2 to 5); NOT RUN, so not proven in a database. The TypeScript checker has the same rules and passes.
- Hand-over says `Status: finished` and is pushed: yes.
Known limits:
- The database test was never run (see above). Treat it as unproven until it runs on the server.
- `create_to_share_ms` is an int, and an int is capped at 1,000,000 (about 16 minutes) by the plan, `validate.ts` and `event_prop_ok`. A larger value makes the whole `plan_shared` event refuse with `bad_property`, so plg3p2 must cap it at 999999 before sending. A test shows the edge; a comment in `plan.ts` says it.
- I made `mode` and `shape` required on `plan_shared` (a plan always has both; B3 and B4 need `mode` to pick out Simple mode). The brief did not say which props are required; plg3p2 must send both. `create_to_share_*` are optional because a plan shared from a repeat or a crew link has no create screen.
- Each event carries its plan in the existing `plan_id` field of the event, not a property. `track_events` drops a `plan_id` that is not a real plan to null without refusing the event, so plg3p2 must send a real plan ID or the count per plan loses that event.
What is left or risky:
- Marks the listed events cannot count fully:
  - B4 "steps": no event carries the number of steps. Simple mode is built as 4 steps, but nothing records it. Needs a `create_to_share_steps` int on `plan_shared` (a later tracking-plan change).
  - B8 "per reachable friend": `message_sent` (capped or not) can be counted per plan, but the number of reachable friends is in no event. "Reachable count" is named in plan/12 section 6 but not in this part's list. Needs a `reachable` int on `plan_shared`, or the warehouse reads it from the plan's guest and member tables.
  - B3 "first visits and return visits apart" (recorded, no mark): no property for it on `taps_to_in` or `link_opened`.
  - B5 "any tap by someone else": counted from `first_friend_reply` (one per plan), `vote_cast` and `guest_joined`. Fine for the plan count; it does not count how many taps.
  - B6: counted from `booking_confirmed` with `route` (`walk_in` is a route word). It does not say who confirmed (venue or organiser); the mark counts both, so this is enough.
- Named in plan/12 section 6 and not added, as the brief said to add none beyond its list: reachable count, hand-off tap, sheet answer, check-in.
- plg3p2 (recording the events) must follow the notes in Known limits. No other file is needed from this part.
- The G3 parts plan (`plan/G3-PARTS.md`, section "plg3p1") matches the brief: same events, same files. No difference.
- Not touched (the review note on notification types): this part adds no notification type.
Blocked on (only if blocked): n/a

## Founder said
nothing

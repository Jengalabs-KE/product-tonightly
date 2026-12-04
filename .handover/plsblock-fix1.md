Status: finished
Model and effort I ran as: sonnet, medium
What I did: On block, the blocked person is now taken off plans the blocker organises and out of Crews the blocker owns; plan chat hides messages across a block (migration plsblock_02).
The block sheet words in People.tsx and their test were corrected to say so. Added API tests and pgTAP checks.
Findings: Major 2: fixed in code, with tests (API tests and pgTAP not run here, see below). Major 1: open. No database could run here.

Choice for Nilay: A blocked person now sees the plan or Crew vanish from their list (and its chat stop answering) if the blocker organised or owned it. No message, notice or chat line is written, but they can notice. The other way is to keep them in and only hide messages, which leaves a harasser in the plan. In plans or Crews somebody else runs, both stay; each simply stops seeing the other's chat messages (the Crew has no chat, so nothing hidden there). Plans that are over (happened, cancelled, expired) keep their rows. Unblock puts nobody back. Parties (kind = party) are not touched: a blocked guest is already refused by the party routes.

Files changed:
- apps/api/src/modules/blocks/routes.ts (removal on block; module comment updated)
- apps/api/test/contract/plsblock.test.ts (4 new tests)
- supabase/migrations/20261205150000_plsblock_02_plan_messages.sql (new)
- supabase/tests/plsblock_02_plan_messages_test.sql (new, 10 checks)
- apps/mobile/src/features/me/People.tsx (block sheet and success words)
- apps/mobile/src/features/me/__tests__/screens.test.tsx (words and test name)
- .handover/plsblock-fix1.md
Wiring files touched: supabase/migrations/20261205150000_plsblock_02_plan_messages.sql (new migration, sorts after plsblock_01)

Tests run and result:
- `pnpm --filter @tonightly/api typecheck`: pass (clean; needed `pnpm install --frozen-lockfile` and the workspace builds first)
- `pnpm --filter @tonightly/api lint`: pass (clean)
- apps/api `TEST_DB_REUSE=1 npx vitest run test/route-table.test.ts test/coverage.test.ts`: pass. `Test Files  2 passed (2)`, `Tests  11 passed (11)`
- `pnpm --filter ./apps/mobile typecheck` and `lint`: pass (clean)
- apps/mobile `npx vitest run src/features/me`: pass. `Test Files  2 passed (2)`, `Tests  87 passed (87)`
- apps/api `test/contract/plsblock.test.ts`: NOT RUN (no database; 20 tests now, 16 old + 4 new; the old 16 also still unrun)
- `supabase test db` plsblock files (plsblock_01 11 checks, plsblock_02 10 checks): NOT RUN
- Extra, not a substitute: I applied the plsblock_02 policy to a throwaway postgis container with stubbed `plan_members`, `blocks`, `is_plan_member` and `is_blocked_between`. Blocker saw A,C,SYS; blocked saw B,C,SYS; third member saw A,B,C,SYS. That shows the policy SQL parses and behaves; it is not the real test.

Self-check against the brief:
- Blocked person off the blocker's plans and Crews, and cannot read or post: code deletes `plan_members` (any answer, not organiser, plan not over) and `crew_members` (blocker is owner); `listMessages` then answers 404 for them, `postMessage` goes through `requireMember`. Test "block removes from my plans and crews" written, not run.
- Others' plans and Crews keep both: the delete is limited to `organiser_id = blocker` and crew owner = blocker; test "block leaves others' plans alone" written, not run.
- Shared plan chat hidden both ways, third members and system lines unchanged: policy in plsblock_02, test "plan chat hidden across a block" and pgTAP file written; policy behaviour seen in the stub run above; real tests not run.
- Nobody told: no insert into notifications, notices or plan_messages; the first test checks notification counts, notices and chat-line count before and after. Not run.
- Unblock restores nothing: no code puts anyone back; test "unblock puts nobody back" written, not run.
- Major 1: NOT closed (see below).
- Hand-over pushed: yes.

Known limits:
- Removal from a plan does not write a `plan_removals` row, because that row would also stop them rejoining after an unblock. Votes, availability and any head count are left as `removeMember` leaves them (it leaves them too). Pitches the blocked person made in an open plan are withdrawn, as `removeMember` does; the lock check is queued.
- Plans that are locked, booking or booked do lose the member (same as an organiser removal). The head count on a booked plan is not changed. Say if bookings should keep the member until the plan is over.
- Parties (`parties/routes.ts`, `listPartyMessages`): it reads `plan_messages` as the service, so the new policy does not apply. It refuses a guest who is blocked with the main host (`blockedWithHost`), so a host and a guest never see each other's updates. But a co-host's update is not hidden from a guest who blocked that co-host, because only the organiser is checked. Fix would be in `parties/routes.ts` (outside my list): filter the query with `private.is_blocked_between(author_id, viewer)`.
- The Crew has no chat read path; blocked pairs in a Crew somebody else owns can still see each other as members. Not in this round.

What is left or risky:
- Major 1 open: run plsblock.test.ts and the plsblock pgTAP files on jenga-cloud. What I tried (about 15 minutes): the cloud container has the Docker client and I could start `dockerd` by hand, and it came up. `docker pull public.ecr.aws/supabase/postgres:17.6.1.066` failed with `error from registry: Data limit exceeded`. `docker pull postgis/postgis:16-3.4` worked, but that image has no Supabase roles, auth/realtime/storage/vault schemas or pgTAP, so the migrations and `apps/api/scripts/test-db.sh` (which copies schemas from the `supabase_db_tonightly` container) cannot run on it. I did not weaken or skip any test. I read the new test rows against the migrations: tables, columns, `plan_members.role`, `crew_members.role`, plan statuses and message kinds match.
- Parties co-host message gap above.

## Founder said
nothing

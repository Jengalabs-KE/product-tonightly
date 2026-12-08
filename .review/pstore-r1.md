# Review pstore r1: store readiness (mac/tonightly-store-readiness)

Draft, before the test runs. Updated as the review goes on.

Round: 1
Findings: 2 (so far)
Blockers: 0
Majors: 2

1. [major] packages/analytics/src/plan.ts:30 Adds `ai_assistant` to the consent types in the tracking plan, but no migration carries the new plan. `packages/analytics/test/plan.test.ts` fails ("the newest migration that sets the plan holds exactly this plan"), and in every database `private.track_events` refuses each `consent_given` and `consent_declined` event with `type: ai_assistant`, which `answerAi` sends on every C-AI answer. Fix: add a tracking-plan migration made with `pnpm --filter @tonightly/analytics plan:sql`, versioned after the newest plan migration. Note that `oracle/pbp96m` also brings a whole-plan migration (`20261209130000_pbp96_01_tracking_plan.sql`): whichever lands second must regenerate its plan so it holds both changes.
2. [major] apps/api/src/modules/follows/routes.ts:25 A block made through these routes does not hide what STORE-READINESS rule 2 and the app say it hides. On main and on this branch, the comment read rule (`take_comments_read`) and the plan chat rule (`plan_messages_member_read`) do not check `private.is_blocked_between`, so after a block the blocker still sees the blocked person's comments under other people's Takes and their messages in shared plan chats. The blocked person also stays in the blocker's plans and Crews. The app's block sheet (`apps/mobile/src/features/me/People.tsx`) says "You won't see each other's Takes, plans or profile", and STORE-READINESS says "The database already hides blocked pairs everywhere". Apple 1.2 asks for a block that works. Fix: land `oracle/plsblock` first (it adds the comment and plan chat rules and the plan and Crew clean-up) and drop this branch's block code, as set out under "Landing order with plsblock".

Tests: (not run yet)
Verdict: fix needed (draft)

## Landing order with plsblock

(Being written.)

## Database tests owed (server gate)

(Being written.)

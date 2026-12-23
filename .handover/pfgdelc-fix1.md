# Hand-over: pfgdelc-fix1 (fix round 1 after review round 1)

Status: finished
Model and effort I ran as: Opus 5.6 (claude-opus-5-6), medium

What I did:
1. A guest's name and amount now come out of the bill message in the plan chat when they delete, old "Start over" messages included.
2. A name the organiser typed keeps its part of the bill, under the organiser's name, in the bill and in the chat. The bill stays open.
3. The migration has the new number 20261223120000.

Files changed:
- `supabase/migrations/20261223120000_pfgdel_01_guest_deletion.sql` (renamed from 20261223110000)
- `supabase/tests/pfgdel_guest_deletion_test.sql`
- `apps/api/test/guests/my-data.test.ts`
- `apps/api/src/modules/privacy/README.md`
- `apps/web/app/(guest)/_components/guest/MyData.tsx`
- `apps/web/app/(guest)/_tests/guest-my-data.test.ts`
- `packages/contracts/src/guest-data.ts` (comments and one route summary; no change of shape)
- `docs/legal/01-privacy-notice.md`, `docs/product/12-privacy-safety-compliance.md` (one line each)
- `.handover/pfgdelc-fix1.md`

`apps/api/src/modules/guests/my-data.ts` needed no change.

Wiring files touched: `supabase/migrations/20261223120000_pfgdel_01_guest_deletion.sql`, this task's own.

The rename is one commit. Majors 1 and 2 are together in a second commit, because they share the same function and test helper.

## How it works

- `private.square_up_text` takes one entry out of a "Square up" text, or puts another name in it. An entry counts only
  when it stands in the list: after "... in all. " or after another amount and a comma, and before ", " or
  ". Please send it to ". The name is compared as plain text, never as a pattern.
- **Same name and same amount:** if someone else on that bill has both, their entry stays. The payer is not counted,
  because the payer is never on the list. This goes a little further than the brief asked.
- A payment mark ("says paid") made under a typed name stays on the bill part, as after an organiser's undo.

## Tests run and result

All through the heavy gate, on my own databases, which are dropped again.

- `pnpm --filter @tonightly/api exec vitest run test/guests/my-data.test.ts`: pass. `Test Files 1 passed (1)`, `Tests 29 passed (29)`
- `supabase test db --remote=<own database> supabase/tests/pfgdel_guest_deletion_test.sql`: pass. `Files=1, Tests=29`, `Result: PASS`
- `pnpm --filter @tonightly/web exec vitest run "app/(guest)/_tests/guest-my-data.test.ts"`: pass. `Test Files 1 passed (1)`, `Tests 13 passed (13)`
- `pnpm --filter @tonightly/contracts exec vitest run`: pass. `Test Files 24 passed (24)`, `Tests 341 passed (341)`
- `pnpm turbo run typecheck lint` for contracts, api and web: pass. `Tasks: 11 successful, 11 total`

Not run: the full suites (order 33), the browser walk `_e2e/my-data.e2e.ts`, and `supabase migration up` on a tree merged with main.

## Self-check against the brief

| Done when | How I know |
| --- | --- |
| A link guest in a posted split: no chat message holds their name with their amount; first, middle, last and only read cleanly | API test "first, middle, last and only" (split and message through the real routes); pgTAP, four cases. The 8 stage tests now post the message too and search every table |
| Part of another name, start of another amount: left alone | API test with "Sal" and "Al", "KSh 200" and "KSh 200,000"; pgTAP, four cases |
| The message of a cancelled Square up loses the entry; another plan's messages stay | API test "Start over" |
| A typed name taken with the link alone and deleted: share, draft ID, open bill and number stay, under the organiser's name | API test "with the link alone nobody can clear what is owed on it", with and without a rename |
| A light guest's deletion still removes the share and settles the bill | The 8 stage tests are green and check "settled" with no number |
| "What goes" and "what stays" are true, typed name and light guest, with and without a bill | `guest-my-data.test.ts`, new test "the bill: ..." |
| The migration's version is on no file of origin/main | Fetched again just before the commit: the last one there is 20261223110000, none has 20261223120000 |
| The hand-over says finished and is pushed | Committed; this session does not push |

## Known limits

- **A message posted after the deletion** from a screen loaded before it can still carry the name. The database cannot stop that.
- **A name in the message that is not the name on the bill part** is not found. The phone app builds the message from
  the names on its screen, so a guest who renames while the payer's split screen is open can cause this. By reading, not tested.
- **A name that itself looks like a list entry** (for example "X KSh 5, Al") could confuse the search. The harm is a wrong chat line.
- A split shared on WhatsApp is outside Plansy.

## What is left or risky

- Round 2 by a fresh reviewer.
- I did not look at the changed page in a browser. Only words changed.
- The review's four low findings are not fixed, as the brief says.
- Question 2 in `.handover/pfgdel-p1.md` (a bill still owed) stays open for Nilay for guests who joined with their own name.

## Founder said

nothing

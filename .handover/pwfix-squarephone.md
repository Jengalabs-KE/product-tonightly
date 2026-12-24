# pwfix-squarephone

Status: finished

Run as: the model named in the brief, effort medium.
Source: `.review/pwalk11-r1.md` (branch of the pwalk11 walk), majors A and B. Branched from `origin/main`.

## What changed

- **A, Custom amounts** (`apps/mobile/src/features/night/screens/SquareUp.tsx`): the amount boxes now stay while
  "The fixed amounts add up to more than the bill." (or another fix-it message) shows under them. Each box keeps
  what was typed. The worked-out figures and the total are hidden until the amounts are right.
- **B, someone who leaves while owing** (`apps/api/src/modules/squareup/routes.ts`): this needed a server change,
  as the server sent no name for members. It now sends the first name of a member who is no longer in the plan.
  It queues no in-app reminder for them. Guests by link are still never told members' names.
- `packages/contracts/src/night.ts`: the comment on `name` only.

## Choice to check

The person who paid can still tap "Send a reminder" for someone who left. It opens their own WhatsApp with the
leaver's first name, has no link into the plan, and counts towards the two reminders.

## Tests run

Each new test failed before its fix (A: the box was gone; B: `name` was `null`).

- API, local test database: `pxleftshare`, `pxbill-square-up`, `ps34-bill-split`, `contract/wiring2`, `guests/my-data`
  - `Test Files  5 passed (5)`
  - `Tests  78 passed (78)`
- Phone app, `src/features/night`:
  - `Test Files  9 passed (9)`
  - `Tests  220 passed (220)`
- Type checks pass: `apps/api`, `apps/mobile`, `packages/contracts`. Lint passes on the changed app files.
- `apps/web` was not changed. Its type check stopped here on a package that was not built (`@tonightly/ui-web`).
- The full suite was not run.

## Done when

- Major A, Custom boxes stay while the message shows: done, with a test.
- Major B, leaver keeps their first name: done, with a test.
- Major B, no reminder they cannot open: done for the in-app reminder, with a test.
- A test that failed first for each: done.
- Tests of changed files and neighbours, type checks: done, as above.

## Known limits

- Not walked in the running app or on a real phone.
- A reminder or payment request queued before the person left is not withdrawn.

## What is left

- Major C of the same walk (Takes, Undo) is not part of this task.
- The merge session tests the merged result.

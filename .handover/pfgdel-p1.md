# pfgdel-p1: a guest with only a link can see and delete their data

Status: finished

Run: pfgdel-p1-a1. Model: Opus 5.6 (claude-opus-5-6), effort medium.

## Note on main (for the orchestrator)

The branch was fast-forwarded from 76cfb9e5c to origin/main f086470a8 at the very start, before any
work and before the orchestrator's message "do not merge main into your branch" arrived. It is left as
it is. The base of this work is therefore f086470a8. Main is not merged again.

## Founder said

(nothing yet)

## What a guest can do now

A person who joined a plan by its link, with no account, opens `/p/<code>/my-data` in the browser they
joined with. The page lists everything Plansy keeps about them for that plan. It says what goes, what
stays, and that it can't be undone. They tap "Delete my data", then "Yes, delete my data".

- **Goes:** name, answers, votes, times, can't-dos with their reason, food needs, allergies, most they'd spend,
  areas, suggestions, their ask for another place, place in the line, photos (files too) and their part of a bill.
- **Phone, email, push:** a link guest has none. Nothing asks for them, and the page says so.
- **Messages:** a link guest cannot write in the plan chat, so there are none.
- **Stays:** the plan; what other people wrote; a place they suggested if the group chose it (no name on
  it); a photo report they sent (it was never linked to them; docs/legal 08 keeps takedown requests).
- **The plan goes on:** decided stays decided, the count drops by one, a seat goes to the next in line. No
  message or notice says who deleted. With a booked table the organiser gets the usual "Resize the
  booking?" offer, with a number and no name.
- It works at every stage: open, decided, happened, called off, expired, and with the link switched off.

### A name the organiser typed is not removed

Anyone with the link can tap "Are you Brian?" on a name nobody has taken. If deleting then removed that
name, a shared link could remove another person. So everything said under the name goes and the token
ends, but the name goes back to the organiser's list as they typed it. If the person had changed the
name, their version goes too. The page says this before the tap.

## Files

- `supabase/migrations/20261223210000_pfgdel_01_guest_deletion.sql`: `private.delete_guest`,
  `private.guest_columns` (the list of tables, read from the foreign keys) and `plan_guests.added_name`.
- `packages/contracts/src/guest-data.ts`, and one line each in `index.ts` and `routes.ts`.
- `apps/api/src/modules/guests/my-data.ts`, and two lines in `app.ts`: `GET /guest/plans/:linkCode/my-data`
  and `POST /guest/plans/:linkCode/my-data/delete`.
- Web, all new: `p/[code]/my-data/page.tsx`, `guest-api/[code]/my-data/route.ts`, `_lib/guest/my-data.ts`,
  `_components/guest/MyData.tsx`. No present guest page was edited.
- Tests: `apps/api/test/guests/my-data.test.ts`, `supabase/tests/pfgdel_guest_deletion_test.sql`,
  `_tests/guest-my-data.test.ts`, `_e2e/my-data.e2e.ts`.
- Docs: `docs/product/12`, a row in the draft `docs/legal/01` section 8, the guest and privacy READMEs.

## Done when, with proof

| Line | Proof |
| --- | --- |
| A test deletes a guest at each stage and finds their name, contact and words in no table | `apps/api/test/guests/my-data.test.ts` deletes at all 8 plan statuses, then searches every table for the guest's words, ID and token. Passed. A link guest has no contact details to find. |
| Another guest, a shared link and an ended session are each refused | Same file: the link alone, another plan's guest, a made-up token, a signed-in member, a reset link (plan open and over) and a removed guest. Another guest of the same plan can only delete themselves. Passed. |
| The organiser's plan still works | Same file: the organiser decides, books and takes new guests after a deletion; a decided plan stays decided; bills and seats settle. Passed. |
| The page looked at, phone size, light and dark | `_e2e/my-data.e2e.ts` on the real API: 4 passed (390 px phone and 1440 px laptop, light and dark). I looked at the phone pictures in both themes, fixed two spacing faults and looked again. Pictures: `~/Work/run/pfgdel-p1-a1/tmp/shots2/`. |

## Tests run

- API: `test/guests` and four neighbours (coverage, route table, album, bill split): 11 files, 135 passed.
- Contracts: 24 files, 341 passed. Web guest tests: 3 files, 40 passed.
- Database (pgTAP): 12 files, 2,276 passed, the new one among them.
- Type check and lint for contracts, api and web: clean.
- "I decide" API tests (`plans-i-decide.test.ts`): 28 passed. Browser walk: 4 passed.
- Not run: the full suites (order 33).

The first API run had one failure, a made-up booking code in the test that the database does not allow. The
first browser walk failed on the test's own theme script. Both were faults in the tests and are fixed.
The code was reviewed only by the session that wrote it. It deletes personal data, so it needs a separate review.

`fastsetup` has no settings for this project, so the test databases were made with `apps/api/scripts/test-db.sh`.

## The line that links to the page (for pfw5 and pf35a)

Nothing links to the page yet. Show this once the guest has joined (`card.you`), in `GuestApp` and
`IDecideGuest`, and on the "ended" and "called off" messages:

```tsx
<a className="pg-link" href={`/p/${encodeURIComponent(code)}/my-data`}>See or delete what we keep about you</a>
```

## What is left

- A separate review of the deletion code.
- pfw5 or pf35a adds the link line above. Until then a guest can only reach the page by typing its address.
- The migration must be applied before the API that calls it goes live.
- Nilay's answers to the questions below.

## Questions for Nilay

1. **A name the organiser typed** stays on the organiser's list after the person deletes. Is that right, or
   should it go too? (If it goes, anyone with the link could remove a name nobody has taken.)
2. **A bill they still owe:** their part goes, as a member's does when they delete an account. The payer then no
   longer sees that amount, and a bill where only they owed becomes settled. The page tells them to settle with
   the payer. No rule on this is written in docs/legal. Keep it so, or keep the amount with no name?
3. **The link was reset after the plan was over:** the guest's old session has ended, so they are refused, but
   their row stays as the record of the night. They must ask the organiser to remove them. Is that enough, or
   should those rows be deleted at the reset?
4. **When the organiser removes a guest,** the first name stays on a bill they were part of (as before this
   work). Should it go then too?
5. The page says "Copies in our backups, until those expire". The number of days in docs/legal is still in
   brackets ([35]). Which number?

## STATUS.md line (for the orchestrator)

> 23 Dec 2026 (pfgdel): a person who joined by a link, with no account, can see and delete what Plansy keeps
> about them for that plan, at `/p/<code>/my-data`, at every stage of the plan. Another guest, the shared link
> alone and an ended session are refused. Open: no guest page links to it yet (the line is in
> `.handover/pfgdel-p1.md`, for pfw5 and pf35a); five questions for Nilay there. One new migration.

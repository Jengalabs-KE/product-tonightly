# pwfix-money

Status: finished. Not seen in a browser: none was allowed for this task.
Ran as: model, on the Mac, own worktree, branch `mac/pwfix-money` from main `dfcf13d55`.

## What changed
All in the staff queue editor (`apps/admin`). `apps/api` and the database are not touched.

- **M1, price:** the box holds shillings and says "In shillings (KSh)". What is typed is stored as cents once. Same for a place's price per head. For another currency the box says "In USD", for example.
- **M2, time:** the box holds Nairobi time and says so. Start and end both.
- **Same mistake, other ways to type it:** a time with a space, with seconds or with none of the zone letters is Nairobi time, whatever clock the staff computer uses. A day with no time is refused with plain words; it used to become 3 AM.
- **Reading, before editing:** a price now reads "KSh 5,200". It showed the stored cents, also in "We have".
- Typing the same text back is no edit.

Files: `apps/admin/src/lib/queue.ts`, `apps/admin/src/components/QueueBench.tsx`, `apps/admin/test/unit/queue-edit.test.tsx` (new), `apps/admin/test/unit/lib.test.ts` (one line: it had written the price mistake down as right).

## Every other field of the editor
Age limit and price band are plain numbers. Opens on, effective date, valid from and valid to are days with no time zone. The rest is text. All are kept as typed; one test per field.

## Tests
Before the fix, the new file: `Tests  34 failed | 2 passed (36)`. The price and time tests failed on the faults. The one-test-per-field checks failed because the new function was not there yet, not because those fields were wrong.

After, new file with `lib`, `queue-notes` and `contract`:
`Test Files  4 passed (4)` / `Tests  67 passed (67)`

New file and `lib` again with the computer's clock on world time:
`Test Files  2 passed (2)` / `Tests  51 passed (51)`

Type check of `apps/admin` and lint of the four files: no errors. Not run: database tests, browser tests, the full suite. Packages were borrowed from the main checkout, which is a little older than this branch; nothing was installed.

## Done when
- M1 fixed, test failed first: yes
- M2 fixed, test failed first: yes
- Every other field checked: yes
- `apps/api` not touched: yes

## Known limits and what is left
- Items already published with a wrong price or time are not corrected by this. Someone should look through the edited queue items.
- The four day-only fields still accept a day-first date with slashes, and the database may read the month wrongly. Not one of the two mistakes, so left.
- Staff outside Nairobi still type Nairobi time. Right for the launch city only.
- M3, M4 and the blockers of the same report are left to their own tasks.

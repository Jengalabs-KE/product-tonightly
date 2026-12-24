# One phone, one person at a time (phone app)

Branch `mac/one-phone-one-person`, on top of `mac/takes-one-account`. **No test, type check or lint has run on it yet, and it is not checked.** Phone app only. No database step, nothing for the API or the web.

## What now holds

When a person leaves the phone (signs out, the session ends, the account is deleted, or someone else signs in):

- **Every page starts afresh.** The three navigators draw their pages through one page layout (`src/shell/onePerson.tsx`), so a new page needs nothing of its own. Someone who was not signed in keeps their page when they sign in.
- **What the app keeps in memory goes.** Each store says how it is thrown away (`forgetWithPerson` in `src/shell/personMemory.ts`), and the session store does it before any page hears of the change.
- **An answer still on its way is dropped,** for every call made as that person (`src/shell/oneAccount.ts`). The booking calls now go the same way.
- **What belongs to the phone stays:** light or dark, reduce motion, smaller photos. What is stored on the phone follows `src/shell/phoneKeys.ts`, as before.

## Done by hand in a few places

- **Ask and "Save a link"** do not use a question or link in the address of a page that someone else opened.
- **The code page** is not started afresh. It is still at work when the session changes: it moves what was kept on the phone, then opens the next page.
- **Settings** starts its own pages afresh, as before: its delete page has something to say after the session has ended.
- **Loaded pages** (`useLoad`) take an answer only for the account and key it was asked for.
- **The hearts:** a late failure for one person no longer touches the next person's list.

## Tests

- `onePersonPages.test.tsx` (20): plans, a plan, a plan being made, parties, a party, Ask, Find friends, a Take being written, a shared link.
- `onePersonStores.test.ts` (15): a list of everything kept in memory. **A new store that is not on the list turns it red,** and so does one that should go but does not say how, or a navigator without the page layout. It cannot see a plain object at the top of a file that code changes later.
- `onePersonSignIn.test.tsx` (2): signing in runs to its end. A guard, not a failing test first.

By reading, 25 of the 33 in the first commit fail there. The new-plan test came with the second round; it fails there too when added.

## Known limits

- When a person's session ends and the same person signs in again, a half-written Take or a chat is not kept. Nobody can know who signs in next.
- The list test looks for `forgetWithPerson(` once in a file. A second store in a file that has one passes without its own.

## Still to look at

The page layout has been read against the router's code, not seen working in the app: the tests stand in for the navigators. Walk it once on a phone build: sign out and in as someone else with Plans, a plan and Ask open.

# pxphoned-test: phone app tests, type check and lint

Tested `91183dae1` (with the change) and `a34668c06` (without it). No code or test file is changed on any pushed branch.

## Result

**Not all green at `91183dae1`.** 3 of the 37 tests in the three files fail, the same 3 in three runs.

| Run | Commit | Passed | Failed | Skipped |
|---|---|---|---|---|
| Three files copied in | a34668c06 | 9 | 26 (and 1 file could not load) | 0 |
| Three files | 91183dae1 | 34 | 3 | 0 |
| All phone tests | 91183dae1 | 2557 | 5 | 2 |

Type check at `91183dae1`: passed (`tsc --noEmit && tsc -p tsconfig.node.json`, exit 0).
Lint at `91183dae1`: passed (eslint on the 24 phone files changed since `a34668c06`, exit 0, no messages).

## The failures at `91183dae1`

In the three files (repeat in every run):

1. `onePersonPages.test.tsx` > Parties > an answer for one person is not drawn for the next. The title made for the first person is still on the page.
2. `onePersonPages.test.tsx` > a party > an answer for one person is not drawn for the next. Same.
3. `onePersonSignIn.test.tsx` > moves the saves and plans kept on the phone, then shows what moved. Expected `/moved?back=1`, got `/name`.
   A temporary copy without the new page wrapper, run on `a34668c06` and then removed, got the same `/name`. So the wrapper does not look like the cause; the test or its setup is the likely place. Not looked into further.

For 1 and 2 the cause was not looked into: it may be the app or the test.

Only in the full run (2 more):

4. `src/features/me/__tests__/screens.test.tsx` > Settings and privacy > off then on brings WhatsApp back too, for one type and for all
5. `src/features/place/__tests__/premium.test.tsx` > place page > M3-13: ratings, Report and Claim answer a press

Those two files run alone: 72 of 72 passed, twice at `91183dae1` and once at `a34668c06`. They look timing-dependent under the load of the full run.

## Full run counts (pasted)

```
 Test Files  4 failed | 163 passed (167)
      Tests  5 failed | 2557 passed | 2 skipped (2564)
   Duration  424.35s
```

## How it was run

- Shared packages built first with `pnpm --filter='@tonightly/mobile^...' run build`. The same build through `turbo` did not start here ("Exec format error").
- Node 22.22.0, pnpm 12.23.0, `pnpm install --frozen-lockfile`.

## Step 1: without the change (`a34668c06`)

`onePersonSignIn.test.tsx` cannot load there, as expected: it imports a file the change adds.

```
 Test Files  3 failed (3)
      Tests  26 failed | 9 passed (35)
```

#### `src/shell/__tests__/onePersonPages.test.tsx`: 6 passed, 14 failed


Failed:

- the Plans tab starts afresh for the next person
  - `AssertionError: expected 'PlansStart a planPlansCrewsHappeningG…' not to contain 'Ann\'s own evening'`
- the Plans tab an answer for one person is not drawn for the next
  - `AssertionError: expected 'PlansStart a planPlansCrewsHappeningG…' not to contain 'Ann\'s own evening'`
- a plan starts afresh for the next person
  - `AssertionError: expected 'Ann\'s own eveningThu 31 Dec · 7:30 –…' not to contain 'Ann\'s own evening'`
- a plan an answer for one person is not drawn for the next
  - `AssertionError: expected 'Ann\'s own eveningThu 31 Dec · 7:30 –…' not to contain 'Ann\'s own evening'`
- Parties starts afresh for the next person
  - `AssertionError: expected 'PartiesOpen for RSVPsAnn\'s own eveni…' not to contain 'Ann\'s own evening'`
- Parties an answer for one person is not drawn for the next
  - `AssertionError: expected 'PartiesOpen for RSVPsAnn\'s own eveni…' not to contain 'Ann\'s own evening'`
- a party starts afresh for the next person
  - `AssertionError: expected 'Ann\'s own eveningHouse party · Sat 5…' not to contain 'Ann\'s own evening'`
- a party an answer for one person is not drawn for the next
  - `AssertionError: expected 'Ann\'s own eveningHouse party · Sat 5…' not to contain 'Ann\'s own evening'`
- a plan read before signing out is read again after it, by the same person too
  - `AssertionError: expected 'Ann\'s own eveningThu 31 Dec · 7:30 –…' not to contain 'Ann\'s own evening'`
- a plan being made: the crews and people in it are not on the next person's page
  - `AssertionError: expected 'New planAWOFriday crew5 peopleChangeW…' not to contain 'Friday crew'`
- Ask starts empty for the next person, also when it was opened with a question
  - `Error: Unable to find an element by: [data-testid="ask-empty"]`
- the smaller pages Find friends: an invite link belongs to the person who made it
  - `AssertionError: expected 'Find friendsFrom your crews and plans…' not to contain 'made-up-invite-token-0000000001'`
- the smaller pages a Take that is half written is not the next person's
  - `AssertionError: expected 'Ann\'s own words.' to be '' // Object.is equality`
- the smaller pages a link shared by one person is not on the save page for the next
  - `AssertionError: expected 'Save from a linkPaste a link from Tik…' not to contain 'https://example.test/anns-own-place'`


Passed:

- the Plans tab stays as it is while the same person is signed in
- a plan stays as it is while the same person is signed in
- Parties stays as it is while the same person is signed in
- a party stays as it is while the same person is signed in
- Ask a question asked before signing in stays for the person who signs in
- the smaller pages a Take whose answer comes after the person left opens no page for the next


#### `src/shell/__tests__/onePersonStores.test.ts`: 3 passed, 12 failed


Failed:

- everything kept in memory is on the list, with what happens to it when the person leaves
  - `AssertionError: expected [ …(79) ] to deeply equal [ …(84) ]`
- everything kept in memory goes with the person when the list says so
  - `AssertionError: expected [ …(14) ] to deeply equal []`
- every navigator draws its pages for one person at a time
  - `AssertionError: expected [ …(3) ] to deeply equal []`
- when a person leaves the party opened last goes, however the session ended
  - `AssertionError: expected true to be false // Object.is equality`
- when a person leaves the booking sheet goes, however the session ended
  - `AssertionError: expected true to be false // Object.is equality`
- when a person leaves cards that were hidden goes, however the session ended
  - `AssertionError: expected true to be false // Object.is equality`
- when a person leaves what was sent from a night goes, however the session ended
  - `AssertionError: expected true to be false // Object.is equality`
- when a person leaves why an "I'm home" was refused goes, however the session ended
  - `AssertionError: expected true to be false // Object.is equality`
- when a person leaves the hearts goes, however the session ended
  - `AssertionError: expected true to be false // Object.is equality`
- when a person leaves a late list of one person's hearts leaves the next person's alone
  - `AssertionError: expected false to be true // Object.is equality`
- an answer on its way is dropped once the person has left
  - `AssertionError: expected 'the answer' to be 401 // Object.is equality`
- an answer on its way is dropped when someone else is signed in by then
  - `AssertionError: expected 'the answer' to be 401 // Object.is equality`


Passed:

- everything kept in memory the check sees a new one
- when a person leaves what belongs to the phone stays
- an answer on its way arrives for the person who asked, and for a visitor who signs in meanwhile


#### `src/features/onboarding/__tests__/onePersonSignIn.test.tsx`: 0 passed, 0 failed

Could not load: Failed to resolve import "@/src/shell/onePerson" from "src/features/onboarding/__tests__/onePersonSignIn.test.tsx". Does the file exist?


## Step 2: with the change (`91183dae1`)

```
 Test Files  2 failed | 1 passed (3)
      Tests  3 failed | 34 passed (37)
```

#### `src/shell/__tests__/onePersonPages.test.tsx`: 18 passed, 2 failed


Failed:

- Parties an answer for one person is not drawn for the next
  - `AssertionError: expected 'PartiesOpen for RSVPsAnn\'s own eveni…' not to contain 'Ann\'s own evening'`
- a party an answer for one person is not drawn for the next
  - `AssertionError: expected 'Ann\'s own eveningHouse party · Sat 5…' not to contain 'Ann\'s own evening'`


Passed:

- the Plans tab starts afresh for the next person
- the Plans tab an answer for one person is not drawn for the next
- the Plans tab stays as it is while the same person is signed in
- a plan starts afresh for the next person
- a plan an answer for one person is not drawn for the next
- a plan stays as it is while the same person is signed in
- Parties starts afresh for the next person
- Parties stays as it is while the same person is signed in
- a party starts afresh for the next person
- a party stays as it is while the same person is signed in
- a plan read before signing out is read again after it, by the same person too
- a plan being made: the crews and people in it are not on the next person's page
- Ask starts empty for the next person, also when it was opened with a question
- Ask a question asked before signing in stays for the person who signs in
- the smaller pages Find friends: an invite link belongs to the person who made it
- the smaller pages a Take that is half written is not the next person's
- the smaller pages a Take whose answer comes after the person left opens no page for the next
- the smaller pages a link shared by one person is not on the save page for the next


#### `src/shell/__tests__/onePersonStores.test.ts`: 15 passed, 0 failed


Passed:

- everything kept in memory is on the list, with what happens to it when the person leaves
- everything kept in memory goes with the person when the list says so
- everything kept in memory the check sees a new one
- every navigator draws its pages for one person at a time
- when a person leaves the party opened last goes, however the session ended
- when a person leaves the booking sheet goes, however the session ended
- when a person leaves cards that were hidden goes, however the session ended
- when a person leaves what was sent from a night goes, however the session ended
- when a person leaves why an "I'm home" was refused goes, however the session ended
- when a person leaves the hearts goes, however the session ended
- when a person leaves what belongs to the phone stays
- when a person leaves a late list of one person's hearts leaves the next person's alone
- an answer on its way is dropped once the person has left
- an answer on its way is dropped when someone else is signed in by then
- an answer on its way arrives for the person who asked, and for a visitor who signs in meanwhile


#### `src/features/onboarding/__tests__/onePersonSignIn.test.tsx`: 1 passed, 1 failed


Failed:

- moves the saves and plans kept on the phone, then shows what moved
  - `AssertionError: expected "vi.fn()" to be called with arguments: [ '/moved?back=1' ] / Received: / 1st vi.fn() call: / [ / -   "/moved?back=1", / +   "/name", / ] / Number of calls: 1`


Passed:

- stays the same page to the end, also when someone else was signed in


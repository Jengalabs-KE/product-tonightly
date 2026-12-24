# pxphonec-test: one person at a time, phone app

Checked: `origin/mac/one-phone-one-person` at `fe6446b9a`, against `a34668c06` (without the change). Only tests were run. No code or test was changed on any pushed branch. All test data is made up.

**Result: not all green. At `fe6446b9a`, 33 of the 36 tests in the three files pass and 3 fail.** The same 3 failed in three runs of those files and again in the full phone run.

| Run | Result |
|---|---|
| `a34668c06` + the three test files | 26 failed, 8 passed (34); `onePersonSignIn` did not load (expected) |
| `fe6446b9a`, the three files | 3 failed, 33 passed (36) |
| `fe6446b9a`, all phone tests | 3 failed, 2558 passed, 2 skipped (2563); 2 files failed, 165 passed (167) |
| `fe6446b9a`, phone type check | pass |
| `fe6446b9a`, lint of the 23 changed phone code files | pass, no messages |
| Extra: `91183dae1` (branch tip), the three files | 3 failed, 34 passed (37), the same 3 |

## Fails at `fe6446b9a`

1. `Parties an answer for one person is not drawn for the next`: the first person's made-up evening is still on the page.
2. `a party an answer for one person is not drawn for the next`: the same.
3. `moves the saves and plans kept on the phone, then shows what moved`: the test expects `/moved?back=1`; the app went to `/name`.

This check did not work out whether each cause is in the app code or in the test.

The branch moved after the commit named in the brief: it now ends at `91183dae1`. That commit was only given the extra run above, not the full tests, type check or lint. The two skipped tests are `shots entry points and states` (light and dark).

The branch note says "25 of the 33 in the first commit fail there". The run here without the change had 26 of 34 failing, which agrees with that note plus the one later test.

## `a34668c06` with the three test files

### src/shell/__tests__/onePersonPages.test.tsx


Failed (14):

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
- a plan being made: the people in it are not on the next person's page
  - `AssertionError: expected 'New planAWOFriday crew4 peopleChangeW…' not to contain 'Friday crew'`
- Ask starts empty for the next person, also when it was opened with a question
  - `Error: Unable to find an element by: [data-testid="ask-empty"]`
- the smaller pages Find friends: an invite link belongs to the person who made it
  - `AssertionError: expected 'Find friendsFrom your crews and plans…' not to contain 'made-up-invite-token-0000000001'`
- the smaller pages a Take that is half written is not the next person's
  - `AssertionError: expected 'Ann\'s own words.' to be '' // Object.is equality`
- the smaller pages a link shared by one person is not on the save page for the next
  - `AssertionError: expected 'Save from a linkPaste a link from Tik…' not to contain 'https://example.test/anns-own-place'`

Passed (5):

- the Plans tab stays as it is while the same person is signed in
- a plan stays as it is while the same person is signed in
- Parties stays as it is while the same person is signed in
- a party stays as it is while the same person is signed in
- Ask a question asked before signing in stays for the person who signs in

### src/shell/__tests__/onePersonStores.test.ts


Failed (12):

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

Passed (3):

- everything kept in memory the check sees a new one
- when a person leaves what belongs to the phone stays
- an answer on its way arrives for the person who asked, and for a visitor who signs in meanwhile

### src/features/onboarding/__tests__/onePersonSignIn.test.tsx

Did not load: Failed to resolve import "@/src/shell/onePerson" from "src/features/onboarding/__tests__/onePersonSignIn.test.tsx". Does the file exist?


## `fe6446b9a`, the same three files

### src/shell/__tests__/onePersonPages.test.tsx


Failed (2):

- Parties an answer for one person is not drawn for the next
  - `AssertionError: expected 'PartiesOpen for RSVPsAnn\'s own eveni…' not to contain 'Ann\'s own evening'`
- a party an answer for one person is not drawn for the next
  - `AssertionError: expected 'Ann\'s own eveningHouse party · Sat 5…' not to contain 'Ann\'s own evening'`

Passed (17):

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
- a plan being made: the people in it are not on the next person's page
- Ask starts empty for the next person, also when it was opened with a question
- Ask a question asked before signing in stays for the person who signs in
- the smaller pages Find friends: an invite link belongs to the person who made it
- the smaller pages a Take that is half written is not the next person's
- the smaller pages a link shared by one person is not on the save page for the next

### src/shell/__tests__/onePersonStores.test.ts


Passed (15):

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

### src/features/onboarding/__tests__/onePersonSignIn.test.tsx


Failed (1):

- moves the saves and plans kept on the phone, then shows what moved
  - `AssertionError: expected "vi.fn()" to be called with arguments: [ '/moved?back=1' ] Received: ['/name'], 1 call.`

Passed (1):

- stays the same page to the end, also when someone else was signed in

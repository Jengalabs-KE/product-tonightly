# pxphoneb-test: phone tests, type check and lint

Branch `mac/one-phone-one-person`. No code and no test was changed.

## Summary

| Run | Result |
|---|---|
| 8f0dcadcd, the two files | 33 tests: 25 failed, 8 passed |
| 38db5a70e, the two files | 33 tests: 31 passed, 2 failed |
| 38db5a70e, all phone tests | 2560 tests: 2556 passed, 2 failed, 2 skipped. Files: 165 passed, 1 failed (166) |
| 38db5a70e, phone type check | passed |
| 38db5a70e, lint of the 21 changed code files | passed, no messages |

The two tests that fail at 38db5a70e:

- `Parties > an answer for one person is not drawn for the next`
- `a party > an answer for one person is not drawn for the next`

They are the only failures in the full run. The pages file was run three more times by itself and the same two failed each time.

## 8f0dcadcd: failed (25)

- [onePersonPages.test.tsx] the Plans tab starts afresh for the next person
  - `AssertionError: expected 'PlansStart a planPlansCrewsHappeningG…' not to contain 'Ann\'s own evening'`
- [onePersonPages.test.tsx] the Plans tab an answer for one person is not drawn for the next
  - `AssertionError: expected 'PlansStart a planPlansCrewsHappeningG…' not to contain 'Ann\'s own evening'`
- [onePersonPages.test.tsx] a plan starts afresh for the next person
  - `AssertionError: expected 'Ann\'s own eveningThu 31 Dec · 7:30 –…' not to contain 'Ann\'s own evening'`
- [onePersonPages.test.tsx] a plan an answer for one person is not drawn for the next
  - `AssertionError: expected 'Ann\'s own eveningThu 31 Dec · 7:30 –…' not to contain 'Ann\'s own evening'`
- [onePersonPages.test.tsx] Parties starts afresh for the next person
  - `AssertionError: expected 'PartiesOpen for RSVPsAnn\'s own eveni…' not to contain 'Ann\'s own evening'`
- [onePersonPages.test.tsx] Parties an answer for one person is not drawn for the next
  - `AssertionError: expected 'PartiesOpen for RSVPsAnn\'s own eveni…' not to contain 'Ann\'s own evening'`
- [onePersonPages.test.tsx] a party starts afresh for the next person
  - `AssertionError: expected 'Ann\'s own eveningHouse party · Sat 5…' not to contain 'Ann\'s own evening'`
- [onePersonPages.test.tsx] a party an answer for one person is not drawn for the next
  - `AssertionError: expected 'Ann\'s own eveningHouse party · Sat 5…' not to contain 'Ann\'s own evening'`
- [onePersonPages.test.tsx] a plan read before signing out is read again after it, by the same person too
  - `AssertionError: expected 'Ann\'s own eveningThu 31 Dec · 7:30 –…' not to contain 'Ann\'s own evening'`
- [onePersonPages.test.tsx] Ask starts empty for the next person, also when it was opened with a question
  - `Error: Unable to find an element by: [data-testid="ask-empty"]`
- [onePersonPages.test.tsx] the smaller pages Find friends: an invite link belongs to the person who made it
  - `AssertionError: expected 'Find friendsFrom your crews and plans…' not to contain 'made-up-invite-token-0000000001'`
- [onePersonPages.test.tsx] the smaller pages a Take that is half written is not the next person's
  - `AssertionError: expected 'Ann\'s own words.' to be '' // Object.is equality`
- [onePersonPages.test.tsx] the smaller pages a link shared by one person is not on the save page for the next
  - `AssertionError: expected 'Save from a linkPaste a link from Tik…' not to contain 'https://example.test/anns-own-place'`
- [onePersonStores.test.ts] everything kept in memory is on the list, with what happens to it when the person leaves
  - `AssertionError: expected [ …(79) ] to deeply equal [ …(82) ]`
- [onePersonStores.test.ts] everything kept in memory goes with the person when the list says so
  - `AssertionError: expected [ …(14) ] to deeply equal []`
- [onePersonStores.test.ts] every navigator draws its pages for one person at a time
  - `AssertionError: expected [ …(3) ] to deeply equal []`
- [onePersonStores.test.ts] when a person leaves the party opened last goes, however the session ended
  - `AssertionError: expected true to be false // Object.is equality`
- [onePersonStores.test.ts] when a person leaves the booking sheet goes, however the session ended
  - `AssertionError: expected true to be false // Object.is equality`
- [onePersonStores.test.ts] when a person leaves cards that were hidden goes, however the session ended
  - `AssertionError: expected true to be false // Object.is equality`
- [onePersonStores.test.ts] when a person leaves what was sent from a night goes, however the session ended
  - `AssertionError: expected true to be false // Object.is equality`
- [onePersonStores.test.ts] when a person leaves why an "I'm home" was refused goes, however the session ended
  - `AssertionError: expected true to be false // Object.is equality`
- [onePersonStores.test.ts] when a person leaves the hearts goes, however the session ended
  - `AssertionError: expected true to be false // Object.is equality`
- [onePersonStores.test.ts] when a person leaves a late list of one person's hearts leaves the next person's alone
  - `AssertionError: expected false to be true // Object.is equality`
- [onePersonStores.test.ts] an answer on its way is dropped once the person has left
  - `AssertionError: expected 'the answer' to be 401 // Object.is equality`
- [onePersonStores.test.ts] an answer on its way is dropped when someone else is signed in by then
  - `AssertionError: expected 'the answer' to be 401 // Object.is equality`

## 8f0dcadcd: passed (8)

- [onePersonPages.test.tsx] the Plans tab stays as it is while the same person is signed in
- [onePersonPages.test.tsx] a plan stays as it is while the same person is signed in
- [onePersonPages.test.tsx] Parties stays as it is while the same person is signed in
- [onePersonPages.test.tsx] a party stays as it is while the same person is signed in
- [onePersonPages.test.tsx] Ask a question asked before signing in stays for the person who signs in
- [onePersonStores.test.ts] everything kept in memory the check sees a new one
- [onePersonStores.test.ts] when a person leaves what belongs to the phone stays
- [onePersonStores.test.ts] an answer on its way arrives for the person who asked, and for a visitor who signs in meanwhile

## 38db5a70e: failed (2)

- [onePersonPages.test.tsx] Parties an answer for one person is not drawn for the next
  - `AssertionError: expected 'PartiesOpen for RSVPsAnn\'s own eveni…' not to contain 'Ann\'s own evening'`
- [onePersonPages.test.tsx] a party an answer for one person is not drawn for the next
  - `AssertionError: expected 'Ann\'s own eveningHouse party · Sat 5…' not to contain 'Ann\'s own evening'`

## 38db5a70e: passed (31)

- [onePersonPages.test.tsx] the Plans tab starts afresh for the next person
- [onePersonPages.test.tsx] the Plans tab an answer for one person is not drawn for the next
- [onePersonPages.test.tsx] the Plans tab stays as it is while the same person is signed in
- [onePersonPages.test.tsx] a plan starts afresh for the next person
- [onePersonPages.test.tsx] a plan an answer for one person is not drawn for the next
- [onePersonPages.test.tsx] a plan stays as it is while the same person is signed in
- [onePersonPages.test.tsx] Parties starts afresh for the next person
- [onePersonPages.test.tsx] Parties stays as it is while the same person is signed in
- [onePersonPages.test.tsx] a party starts afresh for the next person
- [onePersonPages.test.tsx] a party stays as it is while the same person is signed in
- [onePersonPages.test.tsx] a plan read before signing out is read again after it, by the same person too
- [onePersonPages.test.tsx] Ask starts empty for the next person, also when it was opened with a question
- [onePersonPages.test.tsx] Ask a question asked before signing in stays for the person who signs in
- [onePersonPages.test.tsx] the smaller pages Find friends: an invite link belongs to the person who made it
- [onePersonPages.test.tsx] the smaller pages a Take that is half written is not the next person's
- [onePersonPages.test.tsx] the smaller pages a link shared by one person is not on the save page for the next
- [onePersonStores.test.ts] everything kept in memory is on the list, with what happens to it when the person leaves
- [onePersonStores.test.ts] everything kept in memory goes with the person when the list says so
- [onePersonStores.test.ts] everything kept in memory the check sees a new one
- [onePersonStores.test.ts] every navigator draws its pages for one person at a time
- [onePersonStores.test.ts] when a person leaves the party opened last goes, however the session ended
- [onePersonStores.test.ts] when a person leaves the booking sheet goes, however the session ended
- [onePersonStores.test.ts] when a person leaves cards that were hidden goes, however the session ended
- [onePersonStores.test.ts] when a person leaves what was sent from a night goes, however the session ended
- [onePersonStores.test.ts] when a person leaves why an "I'm home" was refused goes, however the session ended
- [onePersonStores.test.ts] when a person leaves the hearts goes, however the session ended
- [onePersonStores.test.ts] when a person leaves what belongs to the phone stays
- [onePersonStores.test.ts] when a person leaves a late list of one person's hearts leaves the next person's alone
- [onePersonStores.test.ts] an answer on its way is dropped once the person has left
- [onePersonStores.test.ts] an answer on its way is dropped when someone else is signed in by then
- [onePersonStores.test.ts] an answer on its way arrives for the person who asked, and for a visitor who signs in meanwhile

## How it was run

- Shared packages built first with `pnpm --filter='@tonightly/mobile^...' run build` (4 packages built). `turbo run build` could not start pnpm on this machine (`Exec format error`).
- Shared packages were not rebuilt for 38db5a70e: it changes no package.
- "Changed files" for lint means the code files changed from a34668c06 to 38db5a70e.
- The branch moved on after these commits: its tip was 91183dae1 (fe6446b9a and 91183dae1 come after 38db5a70e, and both the pages tests and app code change). Those two commits were **not** tested here, so these results say nothing about them.

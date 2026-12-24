# Phone app: tests, type check and lint of one person at a time

Checked: `7ae7a8538` (branch `mac/one-phone-one-person`), against `a34668c06` without the change. No code or test on any pushed branch was changed.

## Result

**Not all green.** Type check and lint of the changed files pass. One of the new tests fails with the change, because of how the test is set up. Two older tests failed once in the full run and passed when their files ran alone.

| Run | Passed | Failed | Notes |
|---|---|---|---|
| Three new files at `a34668c06` | 9 | 26 | the sign-in file cannot load (expected) |
| Three new files at `7ae7a8538` | 36 | 1 | |
| All phone tests at `7ae7a8538` | 2559 | 3 | 2 skipped; 164 of 167 files pass |
| Type check (`pnpm run typecheck`) | pass | | exit 0 |
| Lint (`eslint` on the 24 changed phone files) | pass | | exit 0, no messages |

## The three failures with the change

### 1. `onePersonSignIn.test.tsx`: moves the saves and plans kept on the phone, then shows what moved

- Fails every time: 6 of 6 runs of the new file, and in the full run.
- It expects `/moved?back=1`. The page goes to `/name`, also with a 15 second wait.
- Cause: the test calls `harness({ signedIn: false, firstName: "Amani" })`. The stand-in API treats a sign-in as a new account unless the test passes `newAccount: false`. A new account goes to `/name`.
- With `newAccount: false` added in a throwaway copy (not committed), both tests of the file pass.
- So the fault is in the test, not in the app. Suggested fix: add `newAccount: false` to that one line.

### 2 and 3. Older tests about food needs

- `lostAnswer.test.tsx`: a food need > is not called saved while a change is still on its way
- `screens.test.tsx`: three quick taps and the health-facts yes (v3 `taste-needs`, `health-consent`) > sign-up picked up again after a restart: adding a need keeps the allergy saved before, and shows it ticked
- Both failed once, in the full run (the saved value did not match what was expected).
- The two files alone: 61 of 61 pass, 3 times with the change and 3 times without.
- Likely sensitive to a busy machine (4 processors). This is not proven: the full suite ran once, and not at all without the change.

## Without the change (`a34668c06`)

The two tests asked about by name **both fail there**, as they should:

- Parties > an answer for one person is not drawn for the next: **failed**
- a party > an answer for one person is not drawn for the next: **failed**

`onePersonSignIn.test.tsx` did not load: Failed to resolve import "@/src/shell/onePerson" from "src/features/onboarding/__tests__/onePersonSignIn.test.tsx". Does the file exist?

### Failed (26)

- `onePersonPages.test.tsx`: the Plans tab > starts afresh for the next person
      AssertionError: expected 'PlansStart a planPlansCrewsHappeningG…' not to contain 'Ann\'s own evening'
- `onePersonPages.test.tsx`: the Plans tab > an answer for one person is not drawn for the next
      AssertionError: expected 'PlansStart a planPlansCrewsHappeningG…' not to contain 'Ann\'s own evening'
- `onePersonPages.test.tsx`: a plan > starts afresh for the next person
      AssertionError: expected 'Ann\'s own eveningThu 31 Dec · 7:30 –…' not to contain 'Ann\'s own evening'
- `onePersonPages.test.tsx`: a plan > an answer for one person is not drawn for the next
      AssertionError: expected 'Ann\'s own eveningThu 31 Dec · 7:30 –…' not to contain 'Ann\'s own evening'
- `onePersonPages.test.tsx`: Parties > starts afresh for the next person
      AssertionError: expected 'PartiesOpen for RSVPsAnn\'s own eveni…' not to contain 'Ann\'s own evening'
- `onePersonPages.test.tsx`: Parties > an answer for one person is not drawn for the next
      AssertionError: expected 'PartiesOpen for RSVPsAnn\'s own eveni…' not to contain 'Ann\'s own evening'
- `onePersonPages.test.tsx`: a party > starts afresh for the next person
      AssertionError: expected 'Ann\'s own eveningHouse party · Sat 5…' not to contain 'Ann\'s own evening'
- `onePersonPages.test.tsx`: a party > an answer for one person is not drawn for the next
      AssertionError: expected 'Ann\'s own eveningHouse party · Sat 5…' not to contain 'Ann\'s own evening'
- `onePersonPages.test.tsx`: a plan read before signing out is read again after it, by the same person too
      AssertionError: expected 'Ann\'s own eveningThu 31 Dec · 7:30 –…' not to contain 'Ann\'s own evening'
- `onePersonPages.test.tsx`: a plan being made: the crews and people in it are not on the next person's page
      AssertionError: expected 'New planAWOFriday crew5 peopleChangeW…' not to contain 'Friday crew'
- `onePersonPages.test.tsx`: Ask > starts empty for the next person, also when it was opened with a question
      Error: Unable to find an element by: [data-testid="ask-empty"]
- `onePersonPages.test.tsx`: the smaller pages > Find friends: an invite link belongs to the person who made it
      AssertionError: expected 'Find friendsFrom your crews and plans…' not to contain 'made-up-invite-token-0000000001'
- `onePersonPages.test.tsx`: the smaller pages > a Take that is half written is not the next person's
      AssertionError: expected 'Ann\'s own words.' to be '' // Object.is equality
- `onePersonPages.test.tsx`: the smaller pages > a link shared by one person is not on the save page for the next
      AssertionError: expected 'Save from a linkPaste a link from Tik…' not to contain 'https://example.test/anns-own-place'
- `onePersonStores.test.ts`: everything kept in memory > is on the list, with what happens to it when the person leaves
      AssertionError: expected [ …(79) ] to deeply equal [ …(84) ]
- `onePersonStores.test.ts`: everything kept in memory > goes with the person when the list says so
      AssertionError: expected [ …(14) ] to deeply equal []
- `onePersonStores.test.ts`: every navigator draws its pages for one person at a time
      AssertionError: expected [ …(3) ] to deeply equal []
- `onePersonStores.test.ts`: when a person leaves > the party opened last goes, however the session ended
      AssertionError: expected true to be false // Object.is equality
- `onePersonStores.test.ts`: when a person leaves > the booking sheet goes, however the session ended
      AssertionError: expected true to be false // Object.is equality
- `onePersonStores.test.ts`: when a person leaves > cards that were hidden goes, however the session ended
      AssertionError: expected true to be false // Object.is equality
- `onePersonStores.test.ts`: when a person leaves > what was sent from a night goes, however the session ended
      AssertionError: expected true to be false // Object.is equality
- `onePersonStores.test.ts`: when a person leaves > why an "I'm home" was refused goes, however the session ended
      AssertionError: expected true to be false // Object.is equality
- `onePersonStores.test.ts`: when a person leaves > the hearts goes, however the session ended
      AssertionError: expected true to be false // Object.is equality
- `onePersonStores.test.ts`: when a person leaves > a late list of one person's hearts leaves the next person's alone
      AssertionError: expected false to be true // Object.is equality
- `onePersonStores.test.ts`: an answer on its way > is dropped once the person has left
      AssertionError: expected 'the answer' to be 401 // Object.is equality
- `onePersonStores.test.ts`: an answer on its way > is dropped when someone else is signed in by then
      AssertionError: expected 'the answer' to be 401 // Object.is equality

### Passed (9)

- `onePersonPages.test.tsx`: the Plans tab > stays as it is while the same person is signed in
- `onePersonPages.test.tsx`: a plan > stays as it is while the same person is signed in
- `onePersonPages.test.tsx`: Parties > stays as it is while the same person is signed in
- `onePersonPages.test.tsx`: a party > stays as it is while the same person is signed in
- `onePersonPages.test.tsx`: Ask > a question asked before signing in stays for the person who signs in
- `onePersonPages.test.tsx`: the smaller pages > a Take whose answer comes after the person left opens no page for the next
- `onePersonStores.test.ts`: everything kept in memory > the check sees a new one
- `onePersonStores.test.ts`: when a person leaves > what belongs to the phone stays
- `onePersonStores.test.ts`: an answer on its way > arrives for the person who asked, and for a visitor who signs in meanwhile

## With the change, the three new files

`onePersonPages.test.tsx`: 20 of 20 pass. `onePersonStores.test.ts`: 15 of 15 pass. `onePersonSignIn.test.tsx`: 1 passes (stays the same page to the end, also when someone else was signed in), 1 fails (number 1 above).

## How it ran

- Shared packages built first with `pnpm --filter '@tonightly/mobile^...' run build`. The `turbo` command could not start `pnpm` in this container ("Exec format error").
- Node 22.24.0, pnpm 12.23.0, `npx vitest run` in `apps/mobile`.

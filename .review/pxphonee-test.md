# pxphonee-test

**The result on `fe6446b9a` is not what was expected.** Three tests fail there, not one. The two extra ones are:

- `Parties > an answer for one person is not drawn for the next`
- `a party > an answer for one person is not drawn for the next`

Both also fail on `91183dae1`, the commit the test file comes from (an extra run, not asked for). So the file does not pass in full at that commit.

The result on `a34668c06` is as expected: 14 of 20 fail, the new-plan test among them.

## What ran

One file, `apps/mobile/src/shell/__tests__/onePersonPages.test.tsx`, taken from `91183dae1` and copied alone onto each commit, each in its own clean checkout. No code was changed. Shared packages the phone app needs were built first. All data in the tests is made up.

| Commit | Passed | Failed | Runs |
| --- | --- | --- | --- |
| `a34668c06` | 6 | 14 | 1 |
| `fe6446b9a` | 17 | 3 | 3, the same three each time |
| `91183dae1` (extra) | 18 | 2 | 1 |

## `a34668c06`: failing tests

```
Test Files  1 failed (1)
Tests  14 failed | 6 passed (20)
```

1. **the Plans tab > starts afresh for the next person**

   `AssertionError: expected 'PlansStart a planPlansCrewsHappeningG…' not to contain 'Ann\'s own evening'`

2. **the Plans tab > an answer for one person is not drawn for the next**

   `AssertionError: expected 'PlansStart a planPlansCrewsHappeningG…' not to contain 'Ann\'s own evening'`

3. **a plan > starts afresh for the next person**

   `AssertionError: expected 'Ann\'s own eveningThu 31 Dec · 7:30 –…' not to contain 'Ann\'s own evening'`

4. **a plan > an answer for one person is not drawn for the next**

   `AssertionError: expected 'Ann\'s own eveningThu 31 Dec · 7:30 –…' not to contain 'Ann\'s own evening'`

5. **Parties > starts afresh for the next person**

   `AssertionError: expected 'PartiesOpen for RSVPsAnn\'s own eveni…' not to contain 'Ann\'s own evening'`

6. **Parties > an answer for one person is not drawn for the next**

   `AssertionError: expected 'PartiesOpen for RSVPsAnn\'s own eveni…' not to contain 'Ann\'s own evening'`

7. **a party > starts afresh for the next person**

   `AssertionError: expected 'Ann\'s own eveningHouse party · Sat 5…' not to contain 'Ann\'s own evening'`

8. **a party > an answer for one person is not drawn for the next**

   `AssertionError: expected 'Ann\'s own eveningHouse party · Sat 5…' not to contain 'Ann\'s own evening'`

9. **a plan read before signing out is read again after it, by the same person too**

   `AssertionError: expected 'Ann\'s own eveningThu 31 Dec · 7:30 –…' not to contain 'Ann\'s own evening'`

10. **a plan being made: the crews and people in it are not on the next person's page**

   `AssertionError: expected 'New planAWOFriday crew5 peopleChangeW…' not to contain 'Friday crew'`

11. **Ask > starts empty for the next person, also when it was opened with a question**

   `Error: Unable to find an element by: [data-testid="ask-empty"]`

12. **the smaller pages > Find friends: an invite link belongs to the person who made it**

   `AssertionError: expected 'Find friendsFrom your crews and plans…' not to contain 'made-up-invite-token-0000000001'`

13. **the smaller pages > a Take that is half written is not the next person's**

   `AssertionError: expected 'Ann\'s own words.' to be '' // Object.is equality`

14. **the smaller pages > a link shared by one person is not on the save page for the next**

   `AssertionError: expected 'Save from a linkPaste a link from Tik…' not to contain 'https://example.test/anns-own-place'`

## `fe6446b9a`: failing tests

```
Test Files  1 failed (1)
Tests  3 failed | 17 passed (20)
```

1. **Parties > an answer for one person is not drawn for the next**

   `AssertionError: expected 'PartiesOpen for RSVPsAnn\'s own eveni…' not to contain 'Ann\'s own evening'`

2. **a party > an answer for one person is not drawn for the next**

   `AssertionError: expected 'Ann\'s own eveningHouse party · Sat 5…' not to contain 'Ann\'s own evening'`

3. **the smaller pages > a Take whose answer comes after the person left opens no page for the next**

   `AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times Received: 1st vi.fn() call: Array [ "/welcome", ] Number of calls: 1`

Runs two and three gave the same names and `Tests  3 failed | 17 passed (20)`.

## `91183dae1` (extra run)

```
Test Files  1 failed (1)
Tests  2 failed | 18 passed (20)
```

The two tests named at the top fail. `a Take whose answer comes after the person left opens no page for the next` passes, as that commit changes the code it covers.

## Not looked at

Why the two party tests fail: the code was not read for it. Lint, type checks and every other test file were not run.

# pxoneacct-test: Takes lists belong to one account

None of the nine tests expected to fail passes on 94c59cbc6.

| Run | Commit | Passed | Failed | Skipped |
|---|---|---|---|---|
| New test file, tests only | 94c59cbc6 | 9 | 9 | 0 |
| New test file | a34668c06 | 18 | 0 | 0 |
| All phone tests (164 files) | a34668c06 | 2525 | 0 | 2 |

Phone type check on a34668c06: passed (exit 0).
Lint of the changed files on a34668c06: passed (exit 0).

## 94c59cbc6: the 9 failed tests

- a place page's Takes tab > the next person to sign in sees their own list, from its first page
  - `AssertionError: expected [ 'Ben 1', 'Ann 2' ] to deeply equal [ 'Ben 1' ]`
- a place page's Takes tab > an answer that comes after the account changed is not added
  - `AssertionError: expected [ 'Ben 1', 'Ann 2' ] to deeply equal [ 'Ben 1' ]`
- the Takes feed > an answer that comes after the account changed is not added
  - `AssertionError: expected [ 'Ann 1', 'Ann 2' ] to deeply equal [ 'Ben 1' ]`
- the Takes feed > nor with nobody signed in
  - `AssertionError: expected [ 'Ann 1', 'Ann 2' ] to deeply equal []`
- Seen > an answer that comes after the account changed is not added
  - `AssertionError: expected [ 'Ben 1', 'Ann 2' ] to deeply equal [ 'Ben 1' ]`
- a place's Takes > an answer that comes after the account changed is not added
  - `AssertionError: expected [ 'Ben 1', 'Ann 2' ] to deeply equal [ 'Ben 1' ]`
- a place's Takes > nor with nobody signed in
  - `AssertionError: expected [ 'Ann 2' ] to deeply equal []`
- reactions on a place page's Takes tab > are drawn for the person who gave them
  - `Error: Unable to find an element with the text: Yummy · 2.`
- reactions on a place page's Takes tab > an answer that comes after the account changed is not drawn
  - `AssertionError: expected <div dir="auto" …(2)></div> to be null`

## 94c59cbc6: the 9 passed tests

- a place page's Takes tab > the next page is added under the first for the same person
- a place page's Takes tab > nor with nobody signed in
- the Takes feed > the next page is added under the first for the same person
- the Takes feed > the next person to sign in sees their own list, from its first page
- Seen > the next page is added under the first for the same person
- Seen > the next person to sign in sees their own list, from its first page
- Seen > nor with nobody signed in
- a place's Takes > the next page is added under the first for the same person
- a place's Takes > the next person to sign in sees their own list, from its first page

## Count lines

```
94c59cbc6, new file:   Tests  9 failed | 9 passed (18)
a34668c06, new file:   Test Files  1 passed (1)   Tests  18 passed (18)
a34668c06, all phone:  Test Files  164 passed (164)   Tests  2525 passed | 2 skipped (2527)
```

Command for the new file, in apps/mobile: `npx vitest run src/features/takes/__tests__/oneAccount.test.tsx`.
Lint ran on:

- apps/mobile/src/features/event/EventScreen.tsx
- apps/mobile/src/features/me/data/load.ts
- apps/mobile/src/features/place/PlaceScreen.tsx
- apps/mobile/src/features/place/ReviewsTab.tsx
- apps/mobile/src/features/takes/__tests__/oneAccount.test.tsx

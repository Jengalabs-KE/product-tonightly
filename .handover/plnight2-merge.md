Status: finished (on oracle/plnight2-merge-mac; oracle/plnight2 itself not pushed)
What I did: resolved the conflict markers left in the merge commit e7f5612a, in 8 files.
Choices: the plnight2 side in 7 files (main's side there is the older night code). Chat.tsx takes both: main's kit
imports (ActionButton, Card, TextField) and plnight2's chatMine (authorLabel, isMine).
Tests run and result:
- apps/mobile: tsc (both configs) and eslint pass; `vitest run src/features/night src/shell/__tests__/phone-links.test.ts`: 8 files, 133 passed
- apps/web: tsc and eslint pass; night config: 2 files, 72 passed; src/consumer/test/chatMine.test.ts: 6 passed
- services/notify: phone-link and templates tests (see the commit's report)
- NOT RUN: the rest of the web and mobile suites (Mac load rules), and database tests (server)

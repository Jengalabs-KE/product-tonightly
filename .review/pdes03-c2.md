Check: 2
Fixed: 1
Still open: 0
Tests: pass

Checked: only `git diff 5d65f933 914ab020 -- apps/` (part fix2b), against round 2's finding 1 (`.review/pdes03-r2.md`).
The rest of the branch was not reviewed. Round 2's finding 2 (minor) and finding 3 (low) are not recounted.

## Findings

1. **Key cannot be left out: yes, on both twins.** `OptimisticOptions.key` is now required
   (`apps/mobile/src/shell/optimistic.ts:40`, `apps/web/src/consumer/lib/optimistic.ts:36`). `createOptimistic` takes
   `options: () => OptimisticOptions<A>` with no `| undefined` (mobile :63, web :46). `useOptimistic` takes a required
   `options: OptimisticOptions<A>` (mobile :183, web :164). There are no overloads and no defaults. `keyOf` is now
   `options().key(arg)` with no fallback, and the `#n` counter (`runs`) is gone. The `@ts-expect-error` lines sit in
   `apps/mobile/src/shell/__tests__/optimistic.test.tsx:137,139` and `apps/web/src/consumer/test/optimistic.test.ts:126,128`.
   Both tsconfigs include `**/*.ts` and `**/*.tsx`, and `tsc --listFilesOnly` lists both test files. Both typechecks
   pass, so each line really does hit an error (if it did not, `@ts-expect-error` itself would fail the typecheck).
2. **RSVP order: fixed.** I drove the real cores of both twins (copied as they are into a scratch folder, run with
   tsx) with `key: () => "rsvp"`. Start "no"; tap "maybe", then "yes"; "yes" saves, then "maybe" fails late: screen
   "yes", server "yes", no toast, on both. Also checked: "maybe" fails first, then "yes" saves: screen and server "yes",
   no toast. "yes" fails, "maybe" saves: screen and server "maybe", one toast, and Try again saves "yes" (screen and
   server "yes"). The new test per twin covers the main order.
3. **Round 1's orders: not broken.** Same scratch run, same results as round 2 on both twins: different keys, X fails
   while Y pending, Y ok: screen `{x:0,y:1}`, server `{y:1}`, toast. Different keys, Y fails, X ok: screen
   `{x:1,y:0}`, server `{x:1}`, toast. Same key, newest fails, older ok: screen 1, server 1, toast. Three writes (1 ok,
   3 fails, 2 fails): screen 1, toast. All three fail: screen 0, toast. Success in the middle: screen 2, toast. Newest
   fails, then Try again ok: screen 1, server 1. The two old "no key" tests now run with distinct keys (`a`, `b`)
   through the rig's default key and still pass.
4. **Doc block and twins: right.** Both doc blocks say `key` is required, what it means, that a one-value screen
   passes `() => "rsvp"` and a list passes the item's id, and why leaving it out is a type error. The usage line shows
   `{ key, undo? }`. The two `createOptimistic` cores, with comments stripped, differ by one blank line only. The types
   and the `useOptimistic` signatures are the same. The hooks still differ only in platform wiring (phone fade and
   toast offset).
5. **Assertions and callers: none removed, none left without a key.** The test diff only renames two tests, adds a
   default key to the rig, adds two tests per twin, and gives the phone's `Going` test screen `key: () => "going"`. No
   `expect` line was removed or loosened. Outside the helpers and their tests, nothing in `apps/` calls
   `useOptimistic` or `createOptimistic`, so no caller is left without a key.
   Not a finding: the new RSVP tests check the screen and the toasts, but not a server value, because the rig does not
   keep one. The call that succeeds is the "yes" call, so the server ends on "yes"; the scratch run confirms it.

## Tests run (tip 914ab02, this session)

`pnpm install --frozen-lockfile --config.strict-dep-builds=false`: done (it noted ignored build scripts). The mobile
typecheck first failed on `@tonightly/analytics`, `fixtures` and `geo` not being built. I built `analytics`, `fixtures`,
`huddle-engine`, `geo`, `ui-web` and `services/payments` with `tsc -p tsconfig.build.json`. Nothing from the build is
committed (`git status` stays clean).
- apps/mobile `npx vitest run src/shell/__tests__/optimistic.test.tsx`: `Test Files  1 passed (1)`, `Tests  20 passed (20)`
- apps/web `npx vitest run src/consumer/test/optimistic.test.ts`: `Test Files  1 passed (1)`, `Tests  17 passed (17)`
- `pnpm --filter @tonightly/mobile typecheck`: exit 0, no errors
- `pnpm --filter @tonightly/web typecheck`: exit 0, no errors
- Scratch run on both real cores: every order in findings 2 and 3 gave the results listed there.
- Not run: lint, the full suites (the brief allows neither).

Verdict: the round 2 major is fixed.

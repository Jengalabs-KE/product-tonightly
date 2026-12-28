# pxrows2-run

Status: finished (the run is complete; one test file was red in the joint run and green alone)

Ran as: model sonnet, effort low.
Commit run on: 106e2dade8ee0f205a1b4218038cfeba7c80d0ae (detached checkout, clean after the run).

## What changed
No code. Only this file.

## Tests run, with count lines

Set-up: `pnpm install --frozen-lockfile` (exit 0), then the shared packages.

### 1. apps/mobile, whole suite, alone (`vitest run`), exit 0
     Test Files  191 passed (191)
          Tests  3025 passed | 2 skipped (3027)
       Duration  639.70s

### 2. Run at the same time
- types apps/mobile, `tsc --noEmit`: exit 0, no output
- types apps/mobile, `tsc -p tsconfig.node.json`: exit 0, no output
- types apps/web, `tsc --noEmit`: exit 0, no output
- lint apps/mobile, `eslint .`: exit 0, no output
- services/agents, cost-map.test.ts and cost-map-check-script.test.ts: exit 0
     Test Files  2 passed (2)
          Tests  61 passed (61)
- apps/web, the seven test files changed by 930794263 (link-terms, age-declared, browserKeys, one-account, pf27fix, signed-out, terms-record): **exit 1, RED**
     Test Files  1 failed | 6 passed (7)
          Tests  27 failed | 152 passed (179)

### 2b. The red file once more, by itself (src/consumer/test/terms-record.test.tsx), exit 0
     Test Files  1 passed (1)
          Tests  29 passed (29)

So it is not red every time: red in the joint run (27 of 29), green alone (29 of 29). One run of each.

### 3. API, fresh database ("Built tonightly_api_test from 169 migrations."), terms.test.ts and people.test.ts in one run, exit 0
     Test Files  2 passed (2)
          Tests  23 passed (23)

## Red tests: names and whole messages (joint run)

```text
⎯⎯⎯⎯⎯⎯ Failed Tests 27 ⎯⎯⎯⎯⎯⎯⎯

 FAIL  |web| src/consumer/test/terms-record.test.tsx > the tick at sign-up > is sent to the API once, and marked as taken
TestTimeoutError: Test timed out in 5000ms.
If this is a long-running test, pass a timeout value as the last argument or configure it globally with "testTimeout".
 ❯ src/consumer/test/terms-record.test.tsx:134:3
    132|
    133| describe("the tick at sign-up", () => {
    134|   it("is sent to the API once, and marked as taken", async () => {
       |   ^
    135|     await signIn({ user: user(null), isNewAccount: true, askTerms: tru…
    136|     await until(() => expect(sent).toEqual([TERMS]));

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/21]⎯

 FAIL  |web| src/consumer/test/terms-record.test.tsx > the tick at sign-up > a write that fails holds nobody up, and goes again when the connection is back
AssertionError: expected null to be truthy

- Expected:
true

+ Received:
null

 ❯ type src/consumer/test/terms-record.test.tsx:69:14
     67| async function type(selector: string, value: string) {
     68|   const el = box.querySelector(selector) as HTMLInputElement;
     69|   expect(el).toBeTruthy();
       |              ^
     70|   await act(async () => {
     71|     Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value…
 ❯ signIn src/consumer/test/terms-record.test.tsx:119:9
 ❯ src/consumer/test/terms-record.test.tsx:142:5

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[2/21]⎯

 FAIL  |web| src/consumer/test/terms-record.test.tsx > an account from before > is asked after the code, and goes on once it has ticked
AssertionError: expected null to be truthy

- Expected:
true

+ Received:
null

 ❯ type src/consumer/test/terms-record.test.tsx:69:14
     67| async function type(selector: string, value: string) {
     68|   const el = box.querySelector(selector) as HTMLInputElement;
     69|   expect(el).toBeTruthy();
       |              ^
     70|   await act(async () => {
     71|     Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value…
 ❯ signIn src/consumer/test/terms-record.test.tsx:119:9
 ❯ src/consumer/test/terms-record.test.tsx:158:5

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[3/21]⎯

 FAIL  |web| src/consumer/test/terms-record.test.tsx > an account from before > goes on even when the API cannot take the answer
AssertionError: expected null to be truthy

- Expected:
true

+ Received:
null

 ❯ type src/consumer/test/terms-record.test.tsx:69:14
     67| async function type(selector: string, value: string) {
     68|   const el = box.querySelector(selector) as HTMLInputElement;
     69|   expect(el).toBeTruthy();
       |              ^
     70|   await act(async () => {
     71|     Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value…
 ❯ signIn src/consumer/test/terms-record.test.tsx:119:9
 ❯ src/consumer/test/terms-record.test.tsx:171:5

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[4/21]⎯

 FAIL  |web| src/consumer/test/terms-record.test.tsx > an account from before > with a record at the API is not asked, and the ask is not kept with the session
AssertionError: expected null to be truthy

- Expected:
true

+ Received:
null

 ❯ type src/consumer/test/terms-record.test.tsx:69:14
     67| async function type(selector: string, value: string) {
     68|   const el = box.querySelector(selector) as HTMLInputElement;
     69|   expect(el).toBeTruthy();
       |              ^
     70|   await act(async () => {
     71|     Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value…
 ❯ signIn src/consumer/test/terms-record.test.tsx:119:9
 ❯ src/consumer/test/terms-record.test.tsx:179:5

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[5/21]⎯

 FAIL  |web| src/consumer/test/terms-record.test.tsx > somebody who left the terms step without an answer > is asked when the page is loaded again, and goes on after the tick
AssertionError: expected null to be truthy

- Expected:
true

+ Received:
null

 ❯ type src/consumer/test/terms-record.test.tsx:69:14
     67| async function type(selector: string, value: string) {
     68|   const el = box.querySelector(selector) as HTMLInputElement;
     69|   expect(el).toBeTruthy();
       |              ^
     70|   await act(async () => {
     71|     Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value…
 ❯ signIn src/consumer/test/terms-record.test.tsx:119:9
 ❯ src/consumer/test/terms-record.test.tsx:203:5

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[6/21]⎯

 FAIL  |web| src/consumer/test/terms-record.test.tsx > somebody who left the terms step without an answer > is asked from any page that needs an account, and comes back to it
AssertionError: expected null to be truthy

- Expected:
true

+ Received:
null

 ❯ type src/consumer/test/terms-record.test.tsx:69:14
     67| async function type(selector: string, value: string) {
     68|   const el = box.querySelector(selector) as HTMLInputElement;
     69|   expect(el).toBeTruthy();
       |              ^
     70|   await act(async () => {
     71|     Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value…
 ❯ signIn src/consumer/test/terms-record.test.tsx:119:9
 ❯ src/consumer/test/terms-record.test.tsx:216:5

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[7/21]⎯

 FAIL  |web| src/consumer/test/terms-record.test.tsx > somebody who left the terms step without an answer > is asked in a tab that was open already
AssertionError: expected [] to deeply equal [ Array(1) ]

- Expected
+ Received

- [
-   [
-     "/sign-in?next=%2Fplans%3Ftab%3Dpast",
-   ],
- ]
+ []

 ❯ src/consumer/test/terms-record.test.tsx:228:36
    226|     signedIn();
    227|     await act(async () => void window.dispatchEvent(new StorageEvent("…
    228|     expect(nav.replace.mock.calls).toEqual([[TO_SIGN_IN]]);
       |                                    ^
    229|   });
    230|

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[8/21]⎯

 FAIL  |web| src/consumer/test/terms-record.test.tsx > somebody who left the terms step without an answer > the note is there before the sign-in is, for other tabs
AssertionError: expected null to be truthy

- Expected:
true

+ Received:
null

 ❯ type src/consumer/test/terms-record.test.tsx:69:14
     67| async function type(selector: string, value: string) {
     68|   const el = box.querySelector(selector) as HTMLInputElement;
     69|   expect(el).toBeTruthy();
       |              ^
     70|   await act(async () => {
     71|     Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value…
 ❯ signIn src/consumer/test/terms-record.test.tsx:119:9
 ❯ src/consumer/test/terms-record.test.tsx:235:5

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[9/21]⎯

 FAIL  |web| src/consumer/test/terms-record.test.tsx > somebody who left the terms step without an answer > gets on with no answer from the API, and is not sent round in a circle by a full browser
AssertionError: expected null to be truthy

- Expected:
true

+ Received:
null

 ❯ click src/consumer/test/terms-record.test.tsx:62:14
     60| const settle = () => act(async () => { for (let i = 0; i < 5; i++) awa…
     61| const click = async (el: Element | null | undefined) => {
     62|   expect(el).toBeTruthy();
       |              ^
     63|   await act(async () => (el as HTMLElement).click());
     64|   await settle();
 ❯ src/consumer/test/terms-record.test.tsx:258:11

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[10/21]⎯

 FAIL  |web| src/consumer/test/terms-record.test.tsx > somebody who left the terms step without an answer > somebody signed in from before the note goes on as before
 FAIL  |web| src/consumer/test/terms-record.test.tsx > somebody who left the terms step without an answer > somebody signed in with a record goes on as before
RangeError: Maximum call stack size exceeded
 ❯ Proxy.<anonymous> src/consumer/test/terms-record.test.tsx:256:11
    254|     const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementat…
    255|       if (k === KEY) throw new Error("full");
    256|       set.call(this, k, v);
       |           ^
    257|     });
    258|     await click(box1());
 ❯ Proxy.<anonymous> src/consumer/test/terms-record.test.tsx:256:11
 ❯ Proxy.<anonymous> src/consumer/test/terms-record.test.tsx:256:11
 ❯ Proxy.<anonymous> src/consumer/test/terms-record.test.tsx:256:11

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[11/21]⎯

 FAIL  |web| src/consumer/test/terms-record.test.tsx > somebody who left the terms step without an answer > somebody signed in who ticked goes on as before
 FAIL  |web| src/consumer/test/terms-record.test.tsx > someone stopped at the name step > who ticked the box is not asked again (taken by the API: true)
 FAIL  |web| src/consumer/test/terms-record.test.tsx > someone stopped at the name step > who ticked the box is not asked again (taken by the API: false)
RangeError: Maximum call stack size exceeded
 ❯ Proxy.<anonymous> src/consumer/test/terms-record.test.tsx:256:11
    254|     const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementat…
    255|       if (k === KEY) throw new Error("full");
    256|       set.call(this, k, v);
       |           ^
    257|     });
    258|     await click(box1());
 ❯ Proxy.<anonymous> src/consumer/test/terms-record.test.tsx:256:11
 ❯ Proxy.<anonymous> src/consumer/test/terms-record.test.tsx:256:11
 ❯ Proxy.<anonymous> src/consumer/test/terms-record.test.tsx:256:11

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[12/21]⎯

 FAIL  |web| src/consumer/test/terms-record.test.tsx > somebody who left the terms step without an answer > signing out takes the note
RangeError: Maximum call stack size exceeded
 ❯ Proxy.<anonymous> src/consumer/test/terms-record.test.tsx:256:11
    254|     const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementat…
    255|       if (k === KEY) throw new Error("full");
    256|       set.call(this, k, v);
       |           ^
    257|     });
    258|     await click(box1());
 ❯ Proxy.<anonymous> src/consumer/test/terms-record.test.tsx:256:11
 ❯ Proxy.<anonymous> src/consumer/test/terms-record.test.tsx:256:11
 ❯ Proxy.<anonymous> src/consumer/test/terms-record.test.tsx:256:11
 ❯ Proxy.<anonymous> src/consumer/test/terms-record.test.tsx:256:11

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[13/21]⎯

 FAIL  |web| src/consumer/test/terms-record.test.tsx > later > an answer that waits is sent when a page opens
 FAIL  |web| src/consumer/test/terms-record.test.tsx > later > a copy from before, with no mark, is never sent; nor is another person's
 FAIL  |web| src/consumer/test/terms-record.test.tsx > later > an answer that comes back after a sign-out leaves nothing behind
 FAIL  |web| src/consumer/test/terms-record.test.tsx > someone stopped at the name step > from before terms records is asked there, and the answer goes to the API
RangeError: Maximum call stack size exceeded
 ❯ Proxy.<anonymous> src/consumer/test/terms-record.test.tsx:256:11
    254|     const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementat…
    255|       if (k === KEY) throw new Error("full");
    256|       set.call(this, k, v);
       |           ^
    257|     });
    258|     await click(box1());
 ❯ Proxy.<anonymous> src/consumer/test/terms-record.test.tsx:256:11
 ❯ Proxy.<anonymous> src/consumer/test/terms-record.test.tsx:256:11
 ❯ Proxy.<anonymous> src/consumer/test/terms-record.test.tsx:256:11

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[14/21]⎯

 FAIL  |web| src/consumer/test/terms-record.test.tsx > someone stopped at the name step > with a record at the API from another device is not asked, also after a reload, and nothing is sent
AssertionError: expected null to be truthy

- Expected:
true

+ Received:
null

 ❯ type src/consumer/test/terms-record.test.tsx:69:14
     67| async function type(selector: string, value: string) {
     68|   const el = box.querySelector(selector) as HTMLInputElement;
     69|   expect(el).toBeTruthy();
       |              ^
     70|   await act(async () => {
     71|     Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value…
 ❯ signIn src/consumer/test/terms-record.test.tsx:119:9
 ❯ src/consumer/test/terms-record.test.tsx:364:5

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[15/21]⎯

 FAIL  |web| src/consumer/test/terms-record.test.tsx > someone stopped at the name step > is asked when the API says nothing about a record: one from before the terms step
AssertionError: expected null to be truthy

- Expected:
true

+ Received:
null

 ❯ type src/consumer/test/terms-record.test.tsx:69:14
     67| async function type(selector: string, value: string) {
     68|   const el = box.querySelector(selector) as HTMLInputElement;
     69|   expect(el).toBeTruthy();
       |              ^
     70|   await act(async () => {
     71|     Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value…
 ❯ signIn src/consumer/test/terms-record.test.tsx:119:9
 ❯ src/consumer/test/terms-record.test.tsx:376:5

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[16/21]⎯

 FAIL  |web| src/consumer/test/terms-record.test.tsx > someone stopped at the name step > with no record at the API is asked, a new account or not
AssertionError: expected null to be truthy

- Expected:
true

+ Received:
null

 ❯ type src/consumer/test/terms-record.test.tsx:69:14
     67| async function type(selector: string, value: string) {
     68|   const el = box.querySelector(selector) as HTMLInputElement;
     69|   expect(el).toBeTruthy();
       |              ^
     70|   await act(async () => {
     71|     Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value…
 ❯ signIn src/consumer/test/terms-record.test.tsx:119:9
 ❯ src/consumer/test/terms-record.test.tsx:382:5

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[17/21]⎯

 FAIL  |web| src/consumer/test/terms-record.test.tsx > an account waiting to be deleted > with no record is asked once it is kept, with sign-in's own step
AssertionError: expected null to be truthy

- Expected:
true

+ Received:
null

 ❯ type src/consumer/test/terms-record.test.tsx:69:14
     67| async function type(selector: string, value: string) {
     68|   const el = box.querySelector(selector) as HTMLInputElement;
     69|   expect(el).toBeTruthy();
       |              ^
     70|   await act(async () => {
     71|     Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value…
 ❯ signIn src/consumer/test/terms-record.test.tsx:119:9
 ❯ keep src/consumer/test/terms-record.test.tsx:401:5
 ❯ src/consumer/test/terms-record.test.tsx:413:5

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[18/21]⎯

 FAIL  |web| src/consumer/test/terms-record.test.tsx > an account waiting to be deleted > with a record is not asked
AssertionError: expected null to be truthy

- Expected:
true

+ Received:
null

 ❯ type src/consumer/test/terms-record.test.tsx:69:14
     67| async function type(selector: string, value: string) {
     68|   const el = box.querySelector(selector) as HTMLInputElement;
     69|   expect(el).toBeTruthy();
       |              ^
     70|   await act(async () => {
     71|     Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value…
 ❯ signIn src/consumer/test/terms-record.test.tsx:119:9
 ❯ keep src/consumer/test/terms-record.test.tsx:401:5
 ❯ src/consumer/test/terms-record.test.tsx:430:5

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[19/21]⎯

 FAIL  |web| src/consumer/test/terms-record.test.tsx > an account waiting to be deleted > with a record and no name yet is not asked at the name step once it is kept
AssertionError: expected null to be truthy

- Expected:
true

+ Received:
null

 ❯ type src/consumer/test/terms-record.test.tsx:69:14
     67| async function type(selector: string, value: string) {
     68|   const el = box.querySelector(selector) as HTMLInputElement;
     69|   expect(el).toBeTruthy();
       |              ^
     70|   await act(async () => {
     71|     Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value…
 ❯ signIn src/consumer/test/terms-record.test.tsx:119:9
 ❯ keep src/consumer/test/terms-record.test.tsx:401:5
 ❯ src/consumer/test/terms-record.test.tsx:437:5

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[20/21]⎯

 FAIL  |web| src/consumer/test/terms-record.test.tsx > an account waiting to be deleted > whose box was ticked at sign-in is not asked again: that tick is sent once the account is kept
AssertionError: expected null to be truthy

- Expected:
true

+ Received:
null

 ❯ type src/consumer/test/terms-record.test.tsx:69:14
     67| async function type(selector: string, value: string) {
     68|   const el = box.querySelector(selector) as HTMLInputElement;
     69|   expect(el).toBeTruthy();
       |              ^
     70|   await act(async () => {
     71|     Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value…
 ❯ signIn src/consumer/test/terms-record.test.tsx:119:9
 ❯ keep src/consumer/test/terms-record.test.tsx:401:5
 ❯ src/consumer/test/terms-record.test.tsx:445:5

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[21/21]⎯


 Test Files  1 failed | 6 passed (7)
```

## Done when
- Every count line is in this file: yes.
- Pushed: yes, on the session's assigned branch.
- No test still runs: yes; the database stack and the Docker service started here are stopped.

## Known limits
- The package build through `pnpm turbo run build` failed here at process start ("Exec format error"), so the packages were built with `pnpm -r --filter './packages/*' run build` (exit 0).
- `pnpm db:start` failed on the first try because its Docker network did not exist yet. The network was created by hand with the script's own localhost-only option, then `pnpm db:start` passed. No file changed.
- The cause of the red file was not looked into (run only).
- The assigned branch name does not follow the repository's branch naming rule. It was used because this brief allows no other; rename or drop it when landing.

## What is left
Nothing for this run. The red result in the joint run is for the orchestrator to weigh.

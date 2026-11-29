# Tonightly tests

End-to-end flows and the fake providers every workstream tests against. The data comes from `packages/fixtures` (one made-up Nairobi).

## What is here

```
fakes/                 fake SMS, WhatsApp, model and payment providers on one test clock
  index.ts             createFakes(): the fixture world + a clock + every fake, wired
e2e/
  flows.ts             F-1 to F-12: steps, surfaces, roles, fixtures, what each waits for
  web/                 Playwright: projects web, guest, venue, admin
    playwright.config.ts
    support/           shared test (fixture world, people, slow network) and pendingFlow()
    specs/<project>/   one spec per flow and surface (15 specs)
  mobile/              Maestro: F-1 to F-9 on iOS and Android
    config.yaml        skips everything tagged pending
    flows/             one flow per mobile flow (9)
    subflows/          sign-in by fake number
    scripts/           reads the sign-in code from the fake SMS
unit/                  tests for the fakes and for the flow files (23 tests)
```

## Run

```bash
pnpm install   # from the repo root
```

```bash
pnpm test
```

```bash
pnpm e2e:web
```

`e2e:web` runs 115 Playwright tests today: 14 pass (each checks the fixture data its flow needs, no browser) and 101 are `fixme` steps waiting for screens. It expects the web app on port 5180 and admin on 5181 (`TONIGHTLY_WEB_URL`, `TONIGHTLY_ADMIN_URL` override them). Add `--trace off` unless you need traces.

Maestro runs on the Mac with a simulator or emulator. Every flow is tagged `pending`, so this runs nothing until a tag is removed:

```bash
pnpm e2e:mobile
```

## The fakes

```ts
import { createFakes } from "../fakes/index.js";

const f = createFakes();             // world, clock (at the fixture anchor), sms, whatsapp, model, mpesa
await f.whatsapp.sendTemplate({ to: venue.whatsapp_number, template: "booking_request_v1", params });
f.clock.advanceMinutes(45);          // scripted venues answer, timers fire; nothing really waits
```

| Fake | Plays | Rules it keeps |
| --- | --- | --- |
| `FakeSms` | Sign-in codes | Fake numbers only; `lastCode(phone)`; `failNext()` |
| `FakeWhatsApp` | Consumer and booking numbers | Free text only within 24 hours of the other side's last message, otherwise an approved template; STOP ends all sends; sent, delivered and read events; unreachable numbers fail; the 40 scripted venues reply on the clock |
| `FakeModel` | Any model call, by task and tier | Recorded answers only (strict by default); fixture recordings for every venue reply, every poster and a scope guard; provider down; daily budget breaker; made-up prices so cost maths can be tested |
| `FakeMpesa` | STK Push, status query, refund | Fake numbers and fake tills only; whole shillings 1 to 250,000; one open prompt per phone; the same idempotency key never sends twice; outcomes per phone: success (0), insufficient (1), cancelled (1032), timeout (1037), wrong PIN (2001), lost callback |

Every fake refuses a number outside the fake range (`RealNumberError`).

## Turning a pending step into a real test

1. When a workstream in a flow's `waitsFor` merges, open its spec in `e2e/web/specs/<project>/`.
2. Replace `pendingFlow(...)` with real `test(...)` blocks for the steps that now work; keep `test.fixme` for the rest.
3. For mobile, fix the screen text and ids in `e2e/mobile/flows/<flow>.yaml` and remove the `pending` tag.
4. `unit/flows.test.ts` keeps the catalogue and the files in step; update `flows.ts` if a flow's steps change.

## Status

29 Nov 2026, branch `cloud/tonightly-fixtures` (workstream B33, first part).

**Done.** Fakes for SMS, WhatsApp, model and payments with 17 tests. F-1 to F-12 as pending Playwright specs (web, guest, venue, admin) and F-1 to F-9 as pending Maestro flows, all from one catalogue, with 6 tests that keep them in step. `pnpm test` passes (23 tests); `tsc --noEmit` is clean; `pnpm e2e:web` passes its 14 fixture checks.

**Assumptions:**

1. **App id** for Maestro is `ke.tonightly.app.dev`. B36 sets the real identifiers.
2. **Screen text and test ids** in the Maestro flows come from `docs/product/11`; the apps will change them.
3. **Sign-in in end-to-end runs** reads the code from the fake SMS through a test-only API route, `GET /__test/sms/last-code?phone=` on port 5182. B09 needs to add it, in test mode only.
4. **Ports:** web 5180, admin 5181, API 5182, inside the repo's 5180 to 5189 rule.
5. **WhatsApp templates** in the fake are placeholders until B22 submits the real ones.
6. **M-Pesa result codes** follow Daraja's public documentation for the common cases; B23 checks them against the sandbox.
7. **Model prices** in the fake are invented round numbers, for testing the maths, not budgeting.
8. **`tests/fake-venues/`** is left for B29 (`plan/04` gives it that folder). The scripts it needs are in the fixtures package and already play in `FakeWhatsApp`.
9. **No workspace root yet:** `vitest.config.ts` and `tsconfig.json` alias `@tonightly/fixtures` to its source. Swap to `workspace:*` after B07.

**Next** (needs other work first):

- The eval runner in CI (B28 sets the runner, B34 the CI).
- Wire the fakes into the API's test mode (B09) and the WhatsApp gateway (B06, B22) behind their provider interfaces.
- Turn pending steps into real tests as each flow's screens merge.

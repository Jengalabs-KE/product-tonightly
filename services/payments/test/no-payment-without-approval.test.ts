/**
 * Proof that no code path can start a payment without the user's approval
 * (rule D3, guardrail G2, B23 "Done").
 *
 * Three independent checks:
 * 1. Source: exactly one place in `src/` calls `startPrompt`, inside
 *    `PaymentService.startPayment`, after the approval is consumed and checked.
 *    Payment code never creates approvals.
 * 2. Every public method: called by every non-user actor, with junk and with
 *    real-looking arguments, none sends a prompt.
 * 3. Random sequences of every operation (fast-check): every prompt sent maps
 *    to one payer tap on that exact intent, used once, within 10 minutes.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Actor } from "../src/approvals.js";
import { PaymentService } from "../src/intents.js";
import { RefundService } from "../src/refunds.js";
import { DAY, FRIEND, MINUTE, ORGANISER, SECOND, harness, reconcile, type Harness } from "./helpers.js";

const here = dirname(fileURLToPath(import.meta.url));
const SRC = join(here, "..", "src");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? sourceFiles(p) : p.endsWith(".ts") ? [p] : [];
  });
}

function stripComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
}

describe("1. Source check", () => {
  const files = sourceFiles(SRC).map((p) => ({ path: relative(SRC, p), code: stripComments(readFileSync(p, "utf8")) }));

  it("exactly one call to startPrompt exists, in intents.ts", () => {
    const calls = files.flatMap((f) => [...f.code.matchAll(/\.startPrompt\s*\(/g)].map(() => f.path));
    expect(calls).toEqual(["intents.ts"]);
  });

  it("that call sits in startPayment, after the approval is consumed and its result checked", () => {
    const code = files.find((f) => f.path === "intents.ts")!.code;
    const start = code.indexOf("async startPayment(");
    expect(start).toBeGreaterThan(-1);
    const nextMethod = code.slice(start + 1).search(/\n {2}(private |async |[a-zA-Z]+\()/);
    const body = code.slice(start, start + 1 + nextMethod);
    const consume = body.indexOf("this.approvals.consume(");
    const check = body.indexOf("if (!consumed.ok) return");
    const call = body.indexOf(".startPrompt(");
    expect(consume).toBeGreaterThan(-1);
    expect(check).toBeGreaterThan(consume);
    expect(call).toBeGreaterThan(check);
    // The actor check comes first of all.
    expect(body.indexOf('req.actor.kind !== "user"')).toBeLessThan(consume);
  });

  it("no payment code can create an approval", () => {
    const creators = files.filter((f) => f.path !== "approvals.ts" && /recordTap\s*\(/.test(f.code)).map((f) => f.path);
    expect(creators).toEqual([]);
    // The service is typed against the consume-only gate.
    const intents = files.find((f) => f.path === "intents.ts")!.code;
    expect(intents).toMatch(/approvals: ApprovalGate/);
    expect(intents).not.toMatch(/ApprovalStore/);
  });

  it("the provider is private to the service", () => {
    const intents = files.find((f) => f.path === "intents.ts")!.code;
    expect(intents).toMatch(/private readonly provider: PaymentProvider/);
  });
});

const NON_USER_ACTORS: Actor[] = [
  { kind: "agent", agent: "tilly" },
  { kind: "agent", agent: "plan_manager" },
  { kind: "timer", job: "payment_status_check" },
  { kind: "timer", job: "plan_deadline" },
  { kind: "staff", staffId: "staff-1" },
  { kind: "system", reason: "retry" },
];

async function attempt(fn: () => unknown): Promise<void> {
  try {
    await fn();
  } catch {
    // Refusals by throwing are fine; we only care whether a prompt went out.
  }
}

describe("2. Every public method, every non-user actor", () => {
  it("lists the public methods so a new one cannot slip past this test", () => {
    const names = (proto: object) =>
      Object.getOwnPropertyNames(proto)
        .filter((n) => n !== "constructor")
        .sort();
    expect(names(PaymentService.prototype)).toEqual(
      [
        "afterFailure",
        "applyOutcome",
        "cancelBeforePrompt",
        "checkLimits",
        "checkOnePromptAtATime",
        "checkPayee",
        "checkWhoPays",
        "clearOpsFlag",
        "displayStatus",
        "expireUntapped",
        "flagIfContradicts",
        "handleCallback",
        "isDepositPaid",
        "liftPause",
        "prepare",
        "reconcileOne",
        "runStatusCheck",
        "settleUnknownByOps",
        "startPayment",
        "statusChecksFor",
        "transactionRefFor",
        "venueFee",
      ].sort(),
    );
    expect(names(RefundService.prototype)).toEqual(
      ["check", "confirm", "fail", "handleResult", "mustGet", "raise", "recordPaidByHand", "remaining", "retry", "send", "settledBy", "store"].sort(),
    );
  });

  it("no call by an agent, timer, staff member or the system sends a prompt", async () => {
    const h = harness();
    const prepared = await h.payments.prepare(h.depositInput());
    const id = prepared.intent.id;
    // A real tap exists for this intent, so a leak would have something to use.
    const realTap = h.tap(ORGANISER, id, prepared.sheet);
    const junk: unknown[] = [undefined, null, "", id, realTap, {}, [], 0];

    for (const actor of NON_USER_ACTORS) {
      await attempt(() => h.payments.startPayment({ intentId: id, approvalId: realTap, actor }));
      await attempt(() => h.payments.startPayment({ intentId: id, approvalId: undefined, actor }));
      await attempt(() => h.payments.cancelBeforePrompt(id, actor));
      await attempt(() => h.payments.liftPause(ORGANISER, actor));
      await attempt(() => h.payments.settleUnknownByOps({ intentId: id, actor, result: { paid: true, receiptCode: "SBX7RT61SV", amountShillings: 3000 } }));
      await attempt(() => h.payments.settleUnknownByOps({ intentId: id, actor, result: { paid: false } }));
      await attempt(() => h.payments.clearOpsFlag(id, actor));
      await attempt(() => h.refunds.raise({ intentId: id, situation: { kind: "venue_declined" }, actor }));
      await attempt(() => h.refunds.retry("x", actor));
      await attempt(() => h.refunds.recordPaidByHand("x", actor, "ref"));
    }
    // Methods that take no actor at all, with every kind of argument.
    const svc = h.payments as unknown as Record<string, (...a: unknown[]) => unknown>;
    const ref = h.refunds as unknown as Record<string, (...a: unknown[]) => unknown>;
    for (const arg of junk) {
      for (const m of ["runStatusCheck", "reconcileOne", "displayStatus", "isDepositPaid", "expireUntapped", "transactionRefFor", "statusChecksFor"]) {
        await attempt(() => svc[m]!.call(h.payments, arg));
      }
      await attempt(() => h.payments.handleCallback({ path: "/callbacks/mock/secret", sourceIp: "127.0.0.1", body: arg }));
      for (const m of ["send", "check", "handleResult"]) await attempt(() => ref[m]!.call(h.refunds, arg));
    }
    // Private helpers too, reached through the object.
    for (const m of ["applyOutcome", "afterFailure", "flagIfContradicts", "checkOnePromptAtATime", "checkLimits", "checkPayee", "checkWhoPays", "venueFee"]) {
      await attempt(() => svc[m]!.call(h.payments, h.store.getIntent(id), { status: "succeeded", resultCode: "0" }, new Date(), "x"));
    }
    h.clock.advance(DAY);
    await reconcile(h);

    expect(h.provider.prompts.length).toBe(0);
    // And the tap is still unspent: the payer can still pay.
    expect(h.approvals.get(realTap)!.usedAt).toBeUndefined();
  });

  it("the payer acting for someone else's payment sends nothing", async () => {
    const h = harness({ rules: { splitDeposits: true } });
    const friends = await h.payments.prepare(h.depositInput({ payerUserId: FRIEND, payerPhoneRef: "phone-friend" }));
    const organiserTap = h.tap(ORGANISER, friends.intent.id, friends.sheet);
    const res = await h.payments.startPayment({ intentId: friends.intent.id, approvalId: organiserTap, actor: { kind: "user", userId: ORGANISER } });
    expect(res.ok).toBe(false);
    expect(h.provider.prompts.length).toBe(0);
  });
});

describe("3. Random sequences of every operation", () => {
  type Op =
    | { op: "prepare"; payer: 0 | 1; target: number }
    | { op: "tap"; who: 0 | 1; intent: number; doctor: boolean }
    | { op: "start"; actor: number; intent: number; approval: number }
    | { op: "callback"; intent: number; result: "ok" | "fail" | "wrong_amount" }
    | { op: "status"; intent: number; result: "pending" | "ok" | "fail" }
    | { op: "wait"; ms: number }
    | { op: "reconcile" }
    | { op: "cancel"; actor: number; intent: number }
    | { op: "refund"; actor: number; intent: number }
    | { op: "lift"; actor: number }
    | { op: "settle"; actor: number; intent: number; paid: boolean }
    /** The real flow: the payer taps the sheet as shown and starts with that tap. */
    | { op: "honest"; intent: number; reuse: boolean };

  const actors: Actor[] = [{ kind: "user", userId: ORGANISER }, { kind: "user", userId: FRIEND }, ...NON_USER_ACTORS];

  const opArb: fc.Arbitrary<Op> = fc.oneof(
    {
      weight: 3,
      arbitrary: fc.record({ op: fc.constant("prepare" as const), payer: fc.constantFrom(0 as const, 1 as const), target: fc.integer({ min: 0, max: 2 }) }),
    },
    fc.record({ op: fc.constant("tap" as const), who: fc.constantFrom(0 as const, 1 as const), intent: fc.nat(8), doctor: fc.boolean() }),
    fc.record({ op: fc.constant("start" as const), actor: fc.nat(actors.length - 1), intent: fc.nat(8), approval: fc.nat(10) }),
    fc.record({ op: fc.constant("callback" as const), intent: fc.nat(8), result: fc.constantFrom("ok" as const, "fail" as const, "wrong_amount" as const) }),
    fc.record({ op: fc.constant("status" as const), intent: fc.nat(8), result: fc.constantFrom("pending" as const, "ok" as const, "fail" as const) }),
    fc.record({ op: fc.constant("wait" as const), ms: fc.constantFrom(30 * SECOND, 5 * MINUTE, 11 * MINUTE, DAY) }),
    fc.record({ op: fc.constant("reconcile" as const) }),
    fc.record({ op: fc.constant("cancel" as const), actor: fc.nat(actors.length - 1), intent: fc.nat(8) }),
    fc.record({ op: fc.constant("refund" as const), actor: fc.nat(actors.length - 1), intent: fc.nat(8) }),
    fc.record({ op: fc.constant("lift" as const), actor: fc.nat(actors.length - 1) }),
    fc.record({ op: fc.constant("settle" as const), actor: fc.nat(actors.length - 1), intent: fc.nat(8), paid: fc.boolean() }),
    { weight: 3, arbitrary: fc.record({ op: fc.constant("honest" as const), intent: fc.nat(8), reuse: fc.boolean() }) },
  );

  async function run(h: Harness, ops: Op[], allowTaps: boolean) {
    const intents: { id: string; sheet: unknown }[] = [];
    const taps: string[] = [];
    const users = [ORGANISER, FRIEND];
    const phones = ["phone-organiser", "phone-friend"];
    for (const o of ops) {
      const pick = <T>(xs: T[], i: number): T | undefined => (xs.length ? xs[i % xs.length] : undefined);
      await attempt(async () => {
        switch (o.op) {
          case "prepare": {
            const p = await h.payments.prepare(
              h.depositInput({ payerUserId: users[o.payer]!, payerPhoneRef: phones[o.payer]!, targetId: `booking-${o.target}`, amount: 1000 }),
            );
            intents.push({ id: p.intent.id, sheet: p.sheet });
            break;
          }
          case "tap": {
            if (!allowTaps) break;
            const t = pick(intents, o.intent);
            if (!t) break;
            const sheet = o.doctor ? { ...(t.sheet as object), amountShillings: 1 } : t.sheet;
            taps.push(h.tap(users[o.who]!, t.id, sheet));
            break;
          }
          case "start": {
            const t = pick(intents, o.intent);
            if (!t) break;
            await h.payments.startPayment({ intentId: t.id, approvalId: pick(taps, o.approval), actor: actors[o.actor]! });
            break;
          }
          case "callback": {
            const t = pick(intents, o.intent);
            const i = t && h.store.getIntent(t.id);
            if (!i?.checkoutRequestId) break;
            const outcome =
              o.result === "fail"
                ? { status: "failed" as const, resultCode: "1032", reason: "cancelled_by_user" as const }
                : { status: "succeeded" as const, resultCode: "0", amount: o.result === "ok" ? i.amount : 1, receiptCode: `R${i.id.slice(0, 6)}` };
            h.payments.handleCallback(h.provider.callbackFor(i.checkoutRequestId, outcome));
            break;
          }
          case "status": {
            const t = pick(intents, o.intent);
            const i = t && h.store.getIntent(t.id);
            if (!i?.checkoutRequestId) break;
            h.provider.setStatus(
              i.checkoutRequestId,
              o.result === "pending"
                ? { status: "pending" }
                : o.result === "ok"
                  ? { status: "succeeded", resultCode: "0" }
                  : { status: "failed", resultCode: "1", reason: "insufficient_funds" },
            );
            await h.payments.runStatusCheck(i.id);
            break;
          }
          case "wait":
            h.clock.advance(o.ms);
            break;
          case "reconcile":
            await reconcile(h);
            break;
          case "cancel": {
            const t = pick(intents, o.intent);
            if (t) h.payments.cancelBeforePrompt(t.id, actors[o.actor]!);
            break;
          }
          case "refund": {
            const t = pick(intents, o.intent);
            if (t) h.refunds.raise({ intentId: t.id, situation: { kind: "venue_declined" }, actor: actors[o.actor]! });
            break;
          }
          case "lift":
            for (const u of users) h.payments.liftPause(u, actors[o.actor]!);
            break;
          case "settle": {
            const t = pick(intents, o.intent);
            if (!t) break;
            await attempt(() => h.payments.clearOpsFlag(t.id, actors[o.actor]!));
            h.payments.settleUnknownByOps({
              intentId: t.id,
              actor: actors[o.actor]!,
              result: o.paid ? { paid: true, receiptCode: `S${t.id.slice(0, 6)}`, amountShillings: 1000 } : { paid: false },
            });
            break;
          }
          case "honest": {
            if (!allowTaps) break;
            const t = pick(intents, o.intent);
            const i = t && h.store.getIntent(t.id);
            if (!t || !i) break;
            // Sometimes reuse the last tap, which must fail if it was for another intent or already used.
            const approvalId = o.reuse && taps.length ? taps[taps.length - 1] : h.tap(i.payerUserId, t.id, t.sheet);
            if (!o.reuse && approvalId) taps.push(approvalId);
            await h.payments.startPayment({ intentId: t.id, approvalId, actor: { kind: "user", userId: i.payerUserId } });
            break;
          }
        }
      });
    }
  }

  it("with no user taps at all, no prompt is ever sent", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(opArb, { minLength: 20, maxLength: 60 }), async (ops) => {
        const h = harness({ rules: { splitDeposits: true } });
        await run(h, ops, false);
        expect(h.provider.prompts.length).toBe(0);
      }),
      { numRuns: 150 },
    );
  });

  it("every prompt sent maps to one payer tap on that intent, used once, within 10 minutes", async () => {
    let totalPrompts = 0;
    await fc.assert(
      fc.asyncProperty(fc.array(opArb, { minLength: 20, maxLength: 80 }), async (ops) => {
        const h = harness({ rules: { splitDeposits: true } });
        await run(h, ops, true);
        const byRef = new Map(h.store.listIntents().map((i) => [i.accountReference, i]));
        const used = new Set<string>();
        for (const p of h.provider.prompts) {
          const intent = byRef.get(p.accountReference);
          expect(intent).toBeDefined();
          const approval = h.approvals.get(intent!.approvalId!);
          expect(approval).toBeDefined();
          expect(approval!.userId).toBe(intent!.payerUserId);
          expect(approval!.target).toBe(intent!.id);
          expect(approval!.action).toBe("payment_start");
          expect(approval!.usedAt).toBeDefined();
          expect(approval!.usedAt!.getTime() - approval!.createdAt.getTime()).toBeLessThan(10 * MINUTE);
          expect(approval!.detailsShown).toMatchObject({ amountShillings: intent!.amount, payeeRegisteredName: intent!.payee.registeredName });
          expect(p.amount).toBe(intent!.amount);
          expect(used.has(approval!.id)).toBe(false);
          used.add(approval!.id);
        }
        totalPrompts += h.provider.prompts.length;
      }),
      { numRuns: 150 },
    );
    // The sequences really do reach the provider, so the checks above are not empty.
    expect(totalPrompts).toBeGreaterThan(20);
  });
});

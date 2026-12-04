// plmn08 fix1: two left-over findings in the optimistic core (pdes03 review rounds 1 and 2).
// Only the framework-free core is driven here, so the React and phone modules are stubbed.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it, vi } from "vitest";

// Only the framework-free core of the phone helper is driven here: the file is cut before the React hook and
// its imports, so no phone or React modules are needed.
const ts = createRequire(import.meta.url)("typescript") as typeof import("typescript");
const full = readFileSync(new URL("../../apps/mobile/src/shell/optimistic.ts", import.meta.url), "utf8");
const core = full.slice(full.indexOf("/*\n * Optimistic writes"), full.indexOf("/** Props for the kit Toast"));
const js = ts.transpileModule(core, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { createOptimistic, SAVE_FAILED, TRY_AGAIN, UNDO } = (await import(`data:text/javascript;base64,${Buffer.from(js).toString("base64")}`)) as typeof import("../../apps/mobile/src/shell/optimistic");

type Arg = { v: number };
const flush = () => new Promise<void>((r) => setTimeout(r, 0));

function rig(undo: boolean) {
  let value = 0;
  const toasts: Array<{ id: number; text: string; action: string; onAction: () => void } | null> = [];
  const pending: Array<{ arg: Arg; ok: () => Promise<void>; fail: () => Promise<void> }> = [];
  const call = vi.fn((arg: Arg) => new Promise<void>((resolve, reject) => {
    pending.push({ arg, ok: async () => { resolve(); await flush(); }, fail: async () => { reject(new Error("no")); await flush(); } });
  }));
  let useUndo = undo;
  const ctl = createOptimistic<Arg>(
    (arg) => { const was = value; value = arg.v; return () => { value = was; }; },
    call,
    () => (useUndo ? { key: () => "k", undo: { text: "Done" } } : { key: () => "k" }),
    { toast: (t) => void toasts.push(t) },
  );
  return { ctl, call, pending, toasts, value: () => value, last: () => toasts[toasts.length - 1] ?? null, plain: () => { useUndo = false; } };
}

describe("Try again clears the failure toast", () => {
  it("takes the toast away at once, and a second failure shows a new toast", async () => {
    const r = rig(false);
    r.ctl.run({ v: 5 });
    await r.pending[0]!.fail();
    const first = r.last()!;
    expect(first).toMatchObject({ text: SAVE_FAILED, action: TRY_AGAIN });
    first.onAction();
    expect(r.last()).toBeNull();
    expect(r.value()).toBe(5);
    await r.pending[1]!.fail();
    expect(r.last()).toMatchObject({ text: SAVE_FAILED, action: TRY_AGAIN });
    expect(r.last()!.id).not.toBe(first.id);
    expect(r.value()).toBe(0);
  });
});

describe("Undo with a newer write on the same key", () => {
  it("does not wipe the newer value, and the server's value is what the screen shows", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const r = rig(true);
    r.ctl.run({ v: 1 }); // undo write U, window open
    const undo = r.last()!;
    expect(undo.action).toBe(UNDO);
    r.plain();
    r.ctl.run({ v: 2 }); // plain write P, sent now
    vi.useRealTimers();
    undo.onAction(); // Undo U while P is pending
    await r.pending[0]!.ok(); // P succeeds
    expect(r.value()).toBe(2);
    expect(r.call).toHaveBeenCalledTimes(1);
  });

  it("if the newer write then fails, the screen goes back to the start, not to the undone value", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const r = rig(true);
    r.ctl.run({ v: 1 });
    const undo = r.last()!;
    r.plain();
    r.ctl.run({ v: 2 });
    vi.useRealTimers();
    undo.onAction();
    await r.pending[0]!.fail();
    expect(r.value()).toBe(0);
  });
});

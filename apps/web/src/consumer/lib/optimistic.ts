import { useCallback, useEffect, useRef, useState } from "react";

/*
 * Optimistic writes and undo for the web app (FIX-SPEC pdes03): the twin of apps/mobile/src/shell/optimistic.ts,
 * with the same core and the same words. Client components only.
 *
 *   const { run, toastProps } = useOptimistic(patch, call, { key, undo? });
 *   ...
 *   {toastProps ? <Toast {...toastProps} /> : null}     // Toast from @tonightly/ui-web/v2
 *
 * - `patch(arg)` changes local state at once and returns `revert()`, which puts the value back to what it was before
 *   this patch (a snapshot, not an inverse step).
 * - `call(arg)` saves it. Failure: the value goes back and the toast says "Couldn't save that. Try again." with
 *   Try again. Never a red block in the page.
 * - `undo`: the page changes at once, the toast offers Undo for 6 seconds (10 for calling a plan off), and the call is
 *   made only when the window closes. Undo in the window means no call. Leaving the page does not cancel it: the call
 *   is still made, once, when the window closes.
 * - `key` (required): every caller names which writes are to the same value. Writes with the same key are to the same
 *   value, so a late failure of an older write never overwrites a newer one; if the newest fails, the value goes back
 *   to the last one the server confirmed. A page with one value (a plan's RSVP) passes `() => "rsvp"`; a list passes
 *   the item's id. Leaving it out is a type error, because two writes to the same value would look unrelated.
 * Not for payments, cancelling a confirmed booking or deleting the account.
 */

export const UNDO_MS = 6000;
export const UNDO_CALL_OFF_MS = 10000;
export const SAVE_FAILED = "Couldn't save that. Try again.";
export const TRY_AGAIN = "Try again";
export const UNDO = "Undo";
/** The state-change time: the page fades a reverted value over this long (`.optimistic-revert` in a screen's CSS). */
export const REVERT_FADE_MS = 180;

export type Patch<A> = (arg: A) => () => void;
export type Call<A> = (arg: A) => Promise<unknown>;
export type OptimisticOptions<A> = {
  key: (arg: A) => string;
  undo?: { text: string | ((arg: A) => string); ms?: number };
};
export type ToastState = { id: number; text: string; action: string; onAction: () => void; icon: "check-circle" | "warning-circle"; kind: "undo" | "failed" };
export type Sink = { toast: (t: ToastState | null) => void; beforeRevert?: () => void };
export type Controller<A> = { run: (arg: A) => void; attach: () => void; detach: () => void; dismissToast: () => void };

type Op<A = unknown> = { arg: A; revert: () => void; state: "pending" | "ok" | "failed" };

/** The framework-free core: the hook wraps it, and tests drive it directly. */
export function createOptimistic<A>(patch: Patch<A>, call: Call<A>, options: () => OptimisticOptions<A>, sink: Sink): Controller<A> {
  const chains = new Map<string, Op<A>[]>();
  let attached = true;
  let toastId = 0;
  let shown: ToastState | null = null;

  const show = (t: Omit<ToastState, "id"> | null) => {
    if (!attached) return;
    shown = t ? { ...t, id: ++toastId } : null;
    sink.toast(shown);
  };
  const clearIf = (id: number) => {
    if (shown?.id === id) show(null);
  };
  // Writes with the same key are one chain; writes with different keys never touch each other.
  const keyOf = (arg: A) => options().key(arg);

  function begin(arg: A): { op: Op<A>; key: string } {
    const key = keyOf(arg);
    const op: Op<A> = { arg, revert: patch(arg), state: "pending" };
    const chain = chains.get(key) ?? [];
    chain.push(op);
    chains.set(key, chain);
    return { op, key };
  }

  /**
   * Once no write on this value is still pending, decide what the page shows. If the newest write worked, the page
   * already shows it. If it failed, the page goes back to the value of the newest write that worked (or the start,
   * if none did), and the toast offers Try again for the newest write.
   */
  function resolve(key: string) {
    const chain = chains.get(key);
    if (!chain) return;
    if (chain.some((o) => o.state === "pending")) return;
    chains.delete(key);
    const last = chain[chain.length - 1];
    if (!last || last.state === "ok") return;
    let confirmed = -1;
    chain.forEach((o, i) => {
      if (o.state === "ok") confirmed = i;
    });
    sink.beforeRevert?.();
    // Undoing the first write after the confirmed one puts back the value the server confirmed.
    chain[confirmed + 1]!.revert();
    show({ text: SAVE_FAILED, action: TRY_AGAIN, icon: "warning-circle", kind: "failed", onAction: () => run(last.arg) });
  }

  function settle(key: string, op: Op<A>, ok: boolean) {
    const chain = chains.get(key);
    if (!chain || chain.indexOf(op) < 0) return;
    op.state = ok ? "ok" : "failed";
    resolve(key);
  }

  function send(arg: A, key: string, op: Op<A>) {
    let p: Promise<unknown>;
    try {
      p = call(arg);
    } catch (e) {
      p = Promise.reject(e);
    }
    p.then(() => settle(key, op, true), () => settle(key, op, false));
  }

  function run(arg: A) {
    const opts = options();
    const { op, key } = begin(arg);
    if (!opts.undo) {
      send(arg, key, op);
      return;
    }
    const ms = opts.undo.ms ?? UNDO_MS;
    const text = typeof opts.undo.text === "function" ? opts.undo.text(arg) : opts.undo.text;
    let closed = false;
    let id = 0;
    const timer = setTimeout(() => {
      if (closed) return;
      closed = true;
      clearIf(id);
      send(arg, key, op);
    }, ms);
    show({
      text, action: UNDO, icon: "check-circle", kind: "undo",
      onAction: () => {
        if (closed) return;
        closed = true;
        clearTimeout(timer);
        clearIf(id);
        const chain = chains.get(key);
        const at = chain ? chain.indexOf(op) : -1;
        if (chain && at >= 0) {
          chain.splice(at, 1);
          if (chain.length === 0) chains.delete(key);
        }
        op.revert();
        resolve(key);
      },
    });
    id = shown?.id ?? 0;
  }

  return {
    run,
    attach: () => void (attached = true),
    detach: () => {
      attached = false;
      shown = null;
    },
    dismissToast: () => {
      if (shown) show(null);
    },
  };
}

/** Props for the kit Toast from @tonightly/ui-web/v2. */
export type OptimisticToastProps = { children: string; action: string; onAction: () => void; icon: ToastState["icon"]; duration: number; onDismiss: () => void };

export function useOptimistic<A>(patch: Patch<A>, call: Call<A>, options: OptimisticOptions<A>) {
  const [toast, setToast] = useState<ToastState | null>(null);
  // True for REVERT_FADE_MS after a failed write is put back; a screen adds its `.optimistic-revert` class while it is true.
  const [reverting, setReverting] = useState(false);
  const fadeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The newest patch, call and options, read when a write runs (never while drawing).
  const latest = useRef({ patch, call, options });
  useEffect(() => {
    latest.current = { patch, call, options };
  });
  // One controller while the page is up. Leaving detaches it (no more toasts) but keeps its undo timers, so a
  // pending call is still made, once, when its window closes.
  const ctl = useRef<Controller<A> | null>(null);
  useEffect(() => {
    const made = createOptimistic<A>((a) => latest.current.patch(a), (a) => latest.current.call(a), () => latest.current.options, {
      toast: setToast,
      beforeRevert: () => {
        setReverting(true);
        if (fadeTimer.current) clearTimeout(fadeTimer.current);
        fadeTimer.current = setTimeout(() => setReverting(false), REVERT_FADE_MS);
      },
    });
    ctl.current = made;
    return () => {
      made.detach();
      if (fadeTimer.current) clearTimeout(fadeTimer.current);
    };
  }, []);
  const run = useCallback((a: A) => ctl.current?.run(a), []);
  const dismissToast = useCallback(() => ctl.current?.dismissToast(), []);
  const toastProps: OptimisticToastProps | null = toast
    ? { children: toast.text, action: toast.action, onAction: toast.onAction, icon: toast.icon, duration: toast.kind === "undo" ? 0 : 4000, onDismiss: dismissToast }
    : null;
  return { run, toast, toastProps, dismissToast, reverting };
}

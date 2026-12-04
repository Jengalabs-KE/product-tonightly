/**
 * Nobody posts a Take, a comment or a plan chat message before saying yes to the community rules
 * once (docs/legal/04; Google Play needs terms accepted before posting). Reading is never blocked.
 *
 *   const gate = useRulesGate();
 *   const send = () => gate.guard(doSend);      // doSend runs only after a yes
 *   ...
 *   {gate.sheet}                                // render once on the screen
 *
 * The yes is kept on the phone, per account and per rules version. If the phone cannot read it
 * back, the sheet is shown again: nothing is ever sent silently. A server record of the yes is a
 * later part. Two taps in one frame ask once and send once.
 */
import { useCallback, useEffect, useRef, useState, type ReactElement } from "react";
import { useShell } from "@/src/shell/Shell";
import { RulesSheet } from "./RulesSheet";
import { readAccepted, RULES_VERSION, writeAccepted } from "./rules";

type Pending = { send: () => unknown; userId: string | null; sendAfterAgree: boolean };

export type GuardOptions = {
  /** Called just before the rules sheet opens (close any sheet of your own here). */
  onAsk?: () => void;
  /**
   * Default true: "I agree" runs `send` once. Set false when `send` opens another sheet: "I agree" then
   * only stores the yes and closes the rules sheet, and the person taps again (two sheets never swap).
   */
  sendAfterAgree?: boolean;
};

export type RulesGate = {
  /** Runs `send` now when this account has said yes to the current rules; otherwise shows the sheet and runs it after "I agree". */
  guard: (send: () => unknown, opts?: GuardOptions) => Promise<void>;
  /** The sheet. Render it once on the screen. */
  sheet: ReactElement;
};

export function useRulesGate(opts: { version?: number } = {}): RulesGate {
  const version = opts.version ?? RULES_VERSION;
  const { kv, session } = useShell();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // Read when a person taps, not when the screen last drew: the account may have just changed.
  const signedInUser = useCallback((): string | null => {
    const s = session.getState();
    return s.status === "signedIn" ? s.user.id : null;
  }, [session]);
  // Said yes in this run of the app, as "account|version".
  const said = useRef<string | null>(null);
  const pending = useRef<Pending | null>(null);
  // True from the first tap until the sheet is answered: a second tap does nothing.
  const asking = useRef(false);
  const agreeing = useRef(false);

  const guard = useCallback<RulesGate["guard"]>(async (send, o) => {
    if (asking.current) return;
    const id = signedInUser();
    const stamp = id ? `${id}|${version}` : null;
    if (stamp && said.current === stamp) {
      await send();
      return;
    }
    asking.current = true;
    const yes = id ? await readAccepted(kv, id, version) : false;
    if (yes && stamp) {
      said.current = stamp;
      asking.current = false;
      await send();
      return;
    }
    pending.current = { send, userId: id, sendAfterAgree: o?.sendAfterAgree !== false };
    o?.onAsk?.();
    setOpen(true);
  }, [kv, version, signedInUser]);

  const agree = async () => {
    const p = pending.current;
    if (!p || agreeing.current) return;
    agreeing.current = true;
    pending.current = null;
    setSaving(true);
    // If the phone cannot keep the yes, it still counts for this run of the app.
    if (p.userId) {
      await writeAccepted(kv, p.userId, version);
      said.current = `${p.userId}|${version}`;
    }
    agreeing.current = false;
    asking.current = false;
    setSaving(false);
    setOpen(false);
    // Another account signed in while the sheet was open: its words are not sent for the first.
    if (p.userId !== signedInUser()) return;
    if (!p.sendAfterAgree) return;
    await p.send();
  };

  // The sheet is not open, so nothing is being asked: whichever way it went away, the next tap asks again.
  // (`asking` is set before the stored yes is read, while `open` has not changed, so this does not fire then.)
  useEffect(() => {
    if (!open) asking.current = false;
  }, [open]);
  // The sheet itself torn down while open (not by either button).
  const gone = useCallback(() => {
    if (agreeing.current) return;
    pending.current = null;
    asking.current = false;
    setOpen(false);
  }, []);

  const notNow = () => {
    if (agreeing.current) return;
    pending.current = null;
    asking.current = false;
    setOpen(false);
  };

  return { guard, sheet: <SheetHost onGone={gone}><RulesSheet open={open} busy={saving} onAgree={() => void agree()} onNotNow={notNow} /></SheetHost> };
}

/** Tells the gate when its sheet is removed from the screen while it was open. */
function SheetHost({ onGone, children }: { onGone: () => void; children: ReactElement }) {
  // `onGone` is stable, so this cleanup runs only when the sheet is removed.
  useEffect(() => onGone, [onGone]);
  return children;
}

/**
 * The after-save flow as plain code (no screen): save → toast → (tray, only if switched on).
 *
 *  - With the default setting only the toast shows. The tray needs `trayOn` (Q9 is not answered).
 *  - The tray opens when the toast ends (timeout or dismissed), never over it, and never after Undo.
 *  - It shows 1 to 3 items, one reason each. It closes on scroll, after 8 seconds, on ×, on
 *    "Don't show after saves" (which also switches it off) and when an item is opened.
 *  - It shows at most once in 10 minutes. The time starts when the tray is drawn, and is kept on
 *    the phone, so a restart does not reopen it.
 */
import { shownReasons } from "@tonightly/ui-native/v2";
import type { Kv } from "@/src/shell/kv";
import type { SavedEvent, Target } from "@/src/features/explore/hub/saves";
import { DEFAULT_SETTINGS, SCROLL_CLOSE_PX, TRAY_GAP_MS, TRAY_ITEMS, TRAY_MS, TRAY_READER_MS, type AfterSaveItem, type AfterSaveSettings, type CloseWhy, type MoreLikePort } from "./model";

export const afterSaveKeys = {
  settings: (who: string) => `tonightly.aftersave.settings.${who}`,
  lastTray: (who: string) => `tonightly.aftersave.last-tray.${who}`,
};

export type AfterSaveState = {
  /** "Saved to Want to go · Undo" is up. */
  toast: { target: Target; name?: string; /** Changes with every save, so a new toast restarts its timer. */ seq: number } | null;
  /** The tray is up. */
  tray: { name?: string; items: readonly AfterSaveItem[] } | null;
};

const idOf = (t: Target) => ("placeId" in t ? t.placeId : "eventId" in t ? t.eventId : t.activityId);

/**
 * Up to 3 items, each with exactly one reason the reason rules let through (this screen is the person's
 * own, so a personal reason shows only when personalisation is on). An item with no usable reason, no
 * title or a repeated id is left out, and so is the thing just saved.
 */
export function cleanItems(items: readonly AfterSaveItem[], opts: { saved?: Target; personalised?: boolean } = {}): AfterSaveItem[] {
  const seen = new Set<string>(opts.saved ? [idOf(opts.saved)] : []);
  const out: AfterSaveItem[] = [];
  for (const it of items ?? []) {
    if (out.length >= TRAY_ITEMS) break;
    if (!it || typeof it.id !== "string" || seen.has(it.id)) continue;
    if (typeof it.title !== "string" || it.title.trim() === "") continue;
    const reason = it.reason && typeof it.reason.text === "string" && it.reason.text.trim() !== "" ? shownReasons([it.reason], { shared: false, personalised: opts.personalised === true })[0] : undefined;
    if (!reason) continue;
    seen.add(it.id);
    out.push({ ...it, reason });
  }
  return out;
}

export type ControllerOptions = {
  port: MoreLikePort;
  kv: Kv;
  /** Who the settings belong to: the user ID, or "device". */
  who: string;
  now?: () => number;
  /** Personalisation is on for this person (a personal reason may show). Default off. */
  personalised?: boolean;
};

export class AfterSaveController {
  private state: AfterSaveState = { toast: null, tray: null };
  private settings: AfterSaveSettings = { ...DEFAULT_SETTINGS };
  private lastTrayAt: number | null = null;
  private listeners = new Set<() => void>();
  private trayTimer: ReturnType<typeof setTimeout> | null = null;
  /** Counts saves: an answer from an older save is dropped. */
  private run = 0;
  private ready: { run: number; name?: string; items: AfterSaveItem[] } | null = null;
  private toastOver = false;
  private scrollBase: number | null = null;
  private readonly now: () => number;
  private personalised: boolean;
  private disposed = false;
  private reader = false;
  /** The save the current run is for, so an unsave can tell whether it matters (toast up or not). */
  private runTarget: Target | null = null;
  /** The tray's clock: time used so far, when the running stretch began, and what is holding it (focus, pointer). */
  private trayUsed = 0;
  private trayStarted: number | null = null;
  private holds = new Set<string>();
  private port: MoreLikePort;

  constructor(private readonly o: ControllerOptions) {
    this.now = o.now ?? Date.now;
    this.personalised = o.personalised === true;
    this.port = o.port;
  }

  /* ---- store ---- */
  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => void this.listeners.delete(l);
  };
  getState = () => this.state;
  private set(next: Partial<AfterSaveState>) {
    this.state = { ...this.state, ...next };
    this.listeners.forEach((l) => l());
  }

  /* ---- settings, kept on the phone ---- */
  /** Reads the saved setting and the last time a tray showed. A broken value counts as the default. */
  async load(): Promise<void> {
    const { kv, who } = this.o;
    const [s, t] = await Promise.all([kv.get(afterSaveKeys.settings(who)).catch(() => null), kv.get(afterSaveKeys.lastTray(who)).catch(() => null)]);
    if (this.disposed) return;
    try {
      const v = s ? (JSON.parse(s) as Partial<AfterSaveSettings>) : null;
      this.settings = { trayOn: v?.trayOn === true };
    } catch {
      this.settings = { ...DEFAULT_SETTINGS };
    }
    const n = t === null ? NaN : Number(t);
    // A time set in the future (the clock moved) is ignored.
    this.lastTrayAt = Number.isFinite(n) && n <= this.now() ? n : null;
  }
  getSettings = (): AfterSaveSettings => this.settings;
  /** A new source of ideas. The controller, and any toast on screen, stay as they are. */
  setPort(port: MoreLikePort) {
    this.port = port;
  }
  setPersonalised(on: boolean) {
    this.personalised = on;
  }
  async setTrayOn(on: boolean): Promise<void> {
    this.settings = { ...this.settings, trayOn: on };
    await this.o.kv.set(afterSaveKeys.settings(this.o.who), JSON.stringify(this.settings)).catch(() => undefined);
    this.listeners.forEach((l) => l());
  }

  /** May a tray be drawn now? On, and none in the last 10 minutes. */
  mayShowTray(): boolean {
    if (!this.settings.trayOn) return false;
    const last = this.lastTrayAt;
    return last === null || this.now() - last >= TRAY_GAP_MS || this.now() < last;
  }

  /* ---- the flow ---- */
  /** A heart was turned on: the toast goes up; the tray's ideas are asked for in the meantime. */
  saved(e: SavedEvent) {
    this.closeTray("replaced");
    const run = ++this.run;
    this.runTarget = e.target;
    this.ready = null;
    this.toastOver = false;
    this.set({ toast: { target: e.target, name: e.name, seq: run } });
    if (!this.mayShowTray()) return;
    void this.port
      .moreLike({ target: e.target, name: e.name })
      .then((items) => {
        if (run !== this.run || this.disposed) return;
        const clean = cleanItems(items, { saved: e.target, personalised: this.personalised });
        if (clean.length === 0) return;
        this.ready = { run, name: e.name, items: clean };
        if (this.toastOver) this.openTray();
      })
      .catch(() => undefined); // No ideas: the toast was enough.
  }

  /** Undo on the toast: the toast goes and no tray follows. The caller takes the save back. */
  undo(): Target | null {
    const t = this.state.toast?.target ?? null;
    this.run++;
    this.ready = null;
    this.toastOver = false;
    this.set({ toast: null });
    return t;
  }

  /** The same heart was turned off: its toast is gone, its tray is closed and no tray follows. */
  unsaved(t: Target) {
    const cur = this.runTarget;
    if (!cur || idOf(cur) !== idOf(t) || "placeId" in cur !== "placeId" in t) return;
    this.run++;
    this.runTarget = null;
    this.ready = null;
    this.toastOver = false;
    this.closeTray("replaced");
    if (this.state.toast) this.set({ toast: null });
  }

  /** A screen reader is on: the tray stays 30 seconds (time to reach its buttons) instead of 8. */
  setReader(on: boolean) {
    if (this.reader === on) return;
    this.reader = on;
    // A tray already open gets what is left of the new time.
    if (this.state.tray) this.restartTrayTimer();
  }

  /** Something holds the tray open (keyboard focus, pointer over it): the 8 seconds stop until it lets go. */
  holdTray(why: string, on: boolean) {
    if (!this.state.tray) return;
    if (on) this.holds.add(why);
    else this.holds.delete(why);
    this.restartTrayTimer();
  }

  private restartTrayTimer() {
    if (this.trayTimer) clearTimeout(this.trayTimer);
    this.trayTimer = null;
    if (this.trayStarted !== null) this.trayUsed += Date.now() - this.trayStarted;
    this.trayStarted = null;
    if (!this.state.tray || this.holds.size > 0) return;
    this.trayStarted = Date.now();
    this.trayTimer = setTimeout(() => this.closeTray("timeout"), Math.max(0, (this.reader ? TRAY_READER_MS : TRAY_MS) - this.trayUsed));
  }

  /** The toast ran out of time (or was swiped away). The tray follows if it may. */
  toastEnded() {
    if (!this.state.toast) return;
    this.toastOver = true;
    this.set({ toast: null });
    if (this.ready) this.openTray();
  }

  private openTray() {
    const r = this.ready;
    this.ready = null;
    // Asked again here: the setting or the 10 minutes may have changed during the toast.
    if (!r || r.run !== this.run || !this.mayShowTray()) return;
    this.lastTrayAt = this.now();
    void this.o.kv.set(afterSaveKeys.lastTray(this.o.who), String(this.lastTrayAt)).catch(() => undefined);
    this.scrollBase = null;
    this.trayUsed = 0;
    this.trayStarted = null;
    this.holds.clear();
    this.set({ tray: { name: r.name, items: r.items } });
    this.restartTrayTimer();
  }

  /** The list moved to `y`. The tray closes once it has moved SCROLL_CLOSE_PX from where it first heard. */
  scroll(y: number) {
    if (!this.state.tray || !Number.isFinite(y)) return;
    if (this.scrollBase === null) this.scrollBase = y;
    else if (Math.abs(y - this.scrollBase) >= SCROLL_CLOSE_PX) this.closeTray("scroll");
  }

  closeTray(why: CloseWhy): boolean {
    if (this.trayTimer) clearTimeout(this.trayTimer);
    this.trayTimer = null;
    this.trayStarted = null;
    this.holds.clear();
    this.scrollBase = null;
    if (!this.state.tray) return false;
    this.lastClose = why;
    this.set({ tray: null });
    return true;
  }
  /** Why the last tray closed (for the analytics line and the tests). */
  lastClose: CloseWhy | null = null;

  /** "Don't show after saves" inside the tray: switch the tray off and close it. */
  async dontShow() {
    this.closeTray("off");
    await this.setTrayOn(false);
  }

  dispose() {
    this.disposed = true;
    this.run++;
    if (this.trayTimer) clearTimeout(this.trayTimer);
    this.trayTimer = null;
    this.listeners.clear();
  }
}

/**
 * Saves (hearts) for places, events and things to do (pf23), through the contracts routes. One list per session,
 * shared by every hub screen. Signed out (no-account mode, pb2), a heart is kept on this phone and
 * moves into the account at sign-up (features/onboarding/phoneKept).
 */
import type { Client } from "@tonightly/contracts";
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { phoneKey, readPhoneSaves, togglePhoneSave, type PhoneTarget } from "@/src/features/onboarding/phoneKept";
import type { Kv } from "@/src/shell/kv";
import { forgetWithPerson } from "@/src/shell/personMemory";
import { notForMe } from "./notForMe";
import { useAnalytics, useApi, useSession, useShell } from "@/src/shell/Shell";

export type Target = PhoneTarget;
const keyOf = phoneKey;

class SaveStore {
  private saved = new Map<string, string>(); // target key → save ID
  private pending = new Set<string>();
  private listeners = new Set<() => void>();
  private loadedFor: string | null = null;
  /** Set while signed out: hearts go to this phone's list. */
  private phone: Kv | null = null;
  private version = 0;
  error: string | null = null;

  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => void this.listeners.delete(l);
  };
  snapshot = () => this.version;
  private emit() {
    this.version++;
    this.listeners.forEach((l) => l());
  }

  isSaved(t: Target): boolean {
    return this.saved.has(keyOf(t));
  }
  isPending(t: Target): boolean {
    return this.pending.has(keyOf(t));
  }

  /** No-account mode: the hearts kept on this phone. */
  async loadPhone(kv: Kv) {
    if (this.phone === kv && this.loadedFor === "phone") return;
    this.phone = kv;
    this.loadedFor = "phone";
    this.saved.clear();
    for (const s of await readPhoneSaves(kv)) {
      if (this.loadedFor !== "phone") return;
      this.saved.set(keyOf(s.target), "phone");
    }
    this.emit();
  }

  async load(api: Client, userId: string) {
    if (this.loadedFor === userId) return;
    this.phone = null;
    this.loadedFor = userId;
    this.saved.clear();
    try {
      const r = await api.call("listSaves", { query: { things: "1" } });
      // Signed out (or someone else signed in) while this was loading: drop it.
      if (this.loadedFor !== userId) return;
      for (const s of r.saves) {
        if (s.placeId) this.saved.set(`p:${s.placeId}`, s.id);
        if (s.eventId) this.saved.set(`e:${s.eventId}`, s.id);
        if (s.activityId) this.saved.set(`a:${s.activityId}`, s.id);
      }
    } catch {
      if (this.loadedFor === userId) this.loadedFor = null; // try again next time
    }
    this.emit();
  }

  /** Reads the account's saves again (after the phone's hearts moved in at sign-in). */
  async reload(api: Client, userId: string) {
    this.loadedFor = null;
    await this.load(api, userId);
  }

  reset() {
    this.loadedFor = null;
    this.phone = null;
    this.saved.clear();
    this.pending.clear();
    this.error = null;
    this.emit();
  }

  /** A save that was removed by its ID (in Me): its heart goes off on every screen. */
  forget(t: Target) {
    if (!this.saved.delete(keyOf(t))) return;
    this.emit();
    emitUnsaved(t);
  }

  /** Optimistic toggle; on failure the heart goes back and `error` says why. */
  async toggle(api: Client, t: Target, name?: string): Promise<boolean> {
    const k = keyOf(t);
    if (this.pending.has(k)) return this.saved.has(k);
    if (this.phone && this.loadedFor === "phone") {
      const now = await togglePhoneSave(this.phone, t, name);
      if (now) this.saved.set(k, "phone");
      else this.saved.delete(k);
      this.emit();
      return now;
    }
    this.pending.add(k);
    this.error = null;
    const owner = this.loadedFor;
    const had = this.saved.get(k);
    if (had) this.saved.delete(k);
    else this.saved.set(k, "pending");
    this.emit();
    try {
      if (had) {
        if (had !== "pending") await api.call("deleteSave", { params: { saveId: had } });
      } else {
        const r = await api.call("createSave", { body: t });
        // Signed out (or someone else signed in) meanwhile: this heart isn't theirs.
        if (this.loadedFor === owner) this.saved.set(k, r.save.id);
      }
    } catch {
      if (this.loadedFor !== owner) return false;
      if (had) this.saved.set(k, had);
      else this.saved.delete(k);
      this.error = had ? "We couldn't remove that save. Try again." : "We couldn't save that. Try again.";
    } finally {
      this.pending.delete(k);
      this.emit();
    }
    return this.saved.has(k);
  }

  /** Takes a save away only if it is still there. Never saves. Returns whether it is still saved. */
  async unsave(api: Client, t: Target): Promise<boolean> {
    if (!this.saved.has(keyOf(t))) return false;
    return this.toggle(api, t);
  }
}

export const saveStore = new SaveStore();
forgetWithPerson(() => saveStore.reset());

/**
 * Told after a heart is turned ON (never off, never on a failure). The after-save toast and tray
 * (features/suggest/afterSave) listen here; this file knows nothing about them.
 * `name` is the place or event name when the screen passes one, for "More like Lantern House".
 */
export type SavedEvent = { target: Target; name?: string };
const savedListeners = new Set<(e: SavedEvent) => void>();
export function onSaved(listener: (e: SavedEvent) => void): () => void {
  savedListeners.add(listener);
  return () => void savedListeners.delete(listener);
}
function emitSaved(e: SavedEvent) {
  savedListeners.forEach((l) => {
    try {
      l(e);
    } catch {
      // A listener's fault never breaks a save.
    }
  });
}

/** Told after a heart is turned OFF by the person, so a toast about that save can close. */
const unsavedListeners = new Set<(t: Target) => void>();
export function onUnsaved(listener: (t: Target) => void): () => void {
  unsavedListeners.add(listener);
  return () => void unsavedListeners.delete(listener);
}
function emitUnsaved(t: Target) {
  unsavedListeners.forEach((l) => {
    try {
      l(t);
    } catch {
      // A listener's fault never breaks an unsave.
    }
  });
}

/** The name a feed item goes by, for "More like <name>". Other kinds have none. */
export function saveNameOf(item: { kind: string; name?: string; title?: string }): string | undefined {
  return item.kind === "place" ? item.name : item.kind === "event" ? item.title : undefined;
}

export function useSaves() {
  const api = useApi();
  const analytics = useAnalytics();
  const session = useSession();
  const version = useSyncExternalStore(saveStore.subscribe, saveStore.snapshot, saveStore.snapshot);
  const userId = session.status === "signedIn" ? session.user.id : null;
  const isGuest = session.status === "signedIn" && session.user.kind === "guest";
  const { kv } = useShell();
  useEffect(() => notForMe.forPerson(userId ?? "out"), [userId]);
  useEffect(() => {
    if (userId && !isGuest) void saveStore.load(api, userId);
    else if (session.status === "signedOut") void saveStore.loadPhone(kv);
  }, [api, isGuest, kv, session.status, userId]);
  /** `quiet: true` is for a heart that means something else (the "Notify me" bell): no save toast or tray. */
  const toggle = useCallback(async (t: Target, name?: string, opts?: { quiet?: boolean }) => {
    const was = saveStore.isSaved(t);
    const now = await saveStore.toggle(api, t, name);
    // The tracking plan knows places and events only, so saving a thing to do is not tracked.
    if (now && !("activityId" in t)) analytics.track("place_saved", { target: "placeId" in t ? "place" : "event" });
    if (opts?.quiet) return now;
    if (now && !was) emitSaved({ target: t, name });
    if (!now && was) emitUnsaved(t);
    return now;
  }, [analytics, api]);
  return {
    /** Changes whenever a heart changes: pass to FlatList extraData. */
    version,
    /** Signed out, hearts are kept on this phone; a web guest has no saves. */
    canSave: session.status === "signedOut" || (!!userId && !isGuest),
    /** True while hearts go to this phone (no account). */
    onPhone: session.status === "signedOut",
    signedIn: !!userId,
    isSaved: (t: Target) => saveStore.isSaved(t),
    isPending: (t: Target) => saveStore.isPending(t),
    error: saveStore.error,
    toggle,
  };
}

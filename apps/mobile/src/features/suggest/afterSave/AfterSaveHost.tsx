/**
 * Mount `AfterSaveHost` once, inside the tab shell, above the screens. It listens for saves
 * (hub/saves.ts), draws the toast "Saved to Want to go · Undo", and, only when the person has
 * switched the tray on, the "More like this" tray after the toast. With the default setting only
 * the toast shows.
 *
 * A list that should close the tray on scroll calls `notifyAfterSaveScroll(event.nativeEvent.contentOffset.y)`
 * from its onScroll.
 */
import { Toast } from "@tonightly/ui-native/v2";
import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { AccessibilityInfo } from "react-native";
import { onSaved, onUnsaved, saveStore, type Target } from "@/src/features/explore/hub/saves";
import { useApi, useSession, useShell } from "@/src/shell/Shell";
import { AfterSaveTray } from "./AfterSaveTray";
import { AfterSaveController } from "./controller";
import { fixturePort } from "./fixturePort";
import { WORDS, type AfterSaveItem, type MoreLikePort } from "./model";

/** The controller now on screen, so a list outside the host can say it scrolled. */
let active: AfterSaveController | null = null;
export function notifyAfterSaveScroll(y: number) {
  active?.scroll(y);
}

/** The toast and the tray for one controller. No app services: tests and shots draw this directly. */
export function AfterSaveLayer({ ctl, onUndo, onOpenItem, bottomOffset }: { ctl: AfterSaveController; onUndo: (target: Target) => void; onOpenItem?: (item: AfterSaveItem) => void; bottomOffset?: number }) {
  const state = useSyncExternalStore(ctl.subscribe, ctl.getState, ctl.getState);
  const undo = useCallback(() => {
    const t = ctl.undo();
    if (t) onUndo(t);
  }, [ctl, onUndo]);
  const toastEnded = useCallback(() => ctl.toastEnded(), [ctl]);
  // A screen reader on: the tray stays 30 seconds. Known before the tray opens (the toast takes a while).
  useEffect(() => {
    let live = true;
    void AccessibilityInfo.isScreenReaderEnabled?.().then((on) => { if (live) ctl.setReader(on); }).catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener?.("screenReaderChanged", (on: boolean) => ctl.setReader(on));
    return () => { live = false; sub?.remove?.(); };
  }, [ctl]);
  // The tray opened: say so once, with the real name and count.
  const tray = state.tray;
  useEffect(() => {
    if (tray) AccessibilityInfo.announceForAccessibility?.(WORDS.announce(tray.name, tray.items.length));
  }, [tray]);
  const open = useCallback(
    (item: AfterSaveItem) => {
      ctl.closeTray("item");
      onOpenItem?.(item);
    },
    [ctl, onOpenItem],
  );
  return (
    <>
      {state.toast ? (
        <Toast key={state.toast.seq} action={WORDS.undo} onAction={undo} onDismiss={toastEnded} bottomOffset={bottomOffset}>
          {WORDS.saved}
        </Toast>
      ) : null}
      {state.tray ? (
        <AfterSaveTray name={state.tray.name} items={state.tray.items} bottomOffset={bottomOffset} onClose={() => ctl.closeTray("x")} onOpen={open} onDontShow={() => void ctl.dontShow()} />
      ) : null}
    </>
  );
}

export type AfterSaveHostProps = {
  /** Where the 3 ideas come from. The fixture until `GET /explore` is on main. */
  port?: MoreLikePort;
  /** An idea was tapped. The tray closes first. */
  onOpenItem?: (item: AfterSaveItem) => void;
  /** Personalisation is on for this person: a personal reason may show. Default off. */
  personalised?: boolean;
  /** The tab bar's height plus the inset. */
  bottomOffset?: number;
  /** The controller, when a test or a shot needs to reach it (for example to switch the tray on). */
  controllerRef?: { current: AfterSaveController | null };
};

export function AfterSaveHost({ port, onOpenItem, personalised, bottomOffset, controllerRef }: AfterSaveHostProps) {
  const api = useApi();
  const { kv } = useShell();
  const session = useSession();
  const who = session.status === "signedIn" ? session.user.id : "device";
  // One controller per kv and person. A new port or setting never rebuilds it (that would drop a toast
  // on screen): the port is read through a ref and personalisation is set from an effect.
  const fallback = useMemo(() => fixturePort(), []);
  const ctl = useMemo(() => new AfterSaveController({ port: fallback, kv, who }), [fallback, kv, who]);
  useEffect(() => {
    ctl.setPort(port ?? fallback);
  }, [ctl, port, fallback]);
  useEffect(() => {
    ctl.setPersonalised(personalised === true);
  }, [ctl, personalised]);
  useEffect(() => {
    let live = true;
    void ctl.load().then(() => {
      if (!live) return;
      active = ctl;
      if (controllerRef) controllerRef.current = ctl;
    });
    const stop = onSaved((e) => ctl.saved(e));
    const stopUnsaved = onUnsaved((t) => ctl.unsaved(t));
    return () => {
      live = false;
      stop();
      stopUnsaved();
      if (active === ctl) active = null;
      if (controllerRef?.current === ctl) controllerRef.current = null;
      ctl.dispose();
    };
  }, [ctl, controllerRef]);
  // Undo takes the save back, only if it is still saved (the person may have turned the heart off already).
  const onUndo = useCallback((t: Target) => void saveStore.unsave(api, t), [api]);
  return <AfterSaveLayer ctl={ctl} onUndo={onUndo} onOpenItem={onOpenItem} bottomOffset={bottomOffset} />;
}

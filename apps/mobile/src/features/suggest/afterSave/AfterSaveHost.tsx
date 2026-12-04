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
import { onSaved, saveStore, type Target } from "@/src/features/explore/hub/saves";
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
  const thePort = useMemo(() => port ?? fixturePort(), [port]);
  const ctl = useMemo(() => new AfterSaveController({ port: thePort, kv, who, personalised }), [thePort, kv, who, personalised]);
  useEffect(() => {
    let live = true;
    void ctl.load().then(() => {
      if (!live) return;
      active = ctl;
      if (controllerRef) controllerRef.current = ctl;
    });
    const stop = onSaved((e) => ctl.saved(e));
    return () => {
      live = false;
      stop();
      if (active === ctl) active = null;
      if (controllerRef?.current === ctl) controllerRef.current = null;
      ctl.dispose();
    };
  }, [ctl, controllerRef]);
  // Undo takes the save back. The store flips the heart and tells nobody (it is not a new save).
  const onUndo = useCallback((t: Target) => void saveStore.toggle(api, t), [api]);
  return <AfterSaveLayer ctl={ctl} onUndo={onUndo} onOpenItem={onOpenItem} bottomOffset={bottomOffset} />;
}

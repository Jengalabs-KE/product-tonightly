/**
 * After a save (UI plan row pui15, screen G5): the toast, then the "More like this" tray.
 * The words, numbers and the port live here. No screen code.
 */
import type { ExploreReason } from "@tonightly/ui-native/v2";
import type { Target } from "@/src/features/explore/hub/saves";

/** The tray shows at most 3 items. */
export const TRAY_ITEMS = 3;
/** The tray closes by itself after this long. */
export const TRAY_MS = 8000;
/** With a screen reader on, the tray stays this long (the kit's toast does the same, pui29). */
export const TRAY_READER_MS = 30000;
/** The tray shows at most once in this long (10 minutes). */
export const TRAY_GAP_MS = 10 * 60 * 1000;
/** Scrolling this far (in points) from where the tray opened closes it. */
export const SCROLL_CLOSE_PX = 24;

/** The words on screen. */
export const WORDS = {
  saved: "Saved to Want to go",
  undo: "Undo",
  /** What a screen reader says when the tray opens. */
  announce: (name: string | undefined, n: number) => `${WORDS.title(name)}, ${n} ${n === 1 ? "idea" : "ideas"}`,
  title: (name?: string) => (name && name.trim() ? `More like ${name.trim()}` : "More like this"),
  close: "Close",
  off: "Don't show after saves",
} as const;

/** One idea in the tray: a picture, a name and ONE reason. */
export type AfterSaveItem = {
  id: string;
  kind: "place" | "event" | "thing";
  title: string;
  photo?: string | null;
  /** The one reason ("Open till late"). The tray shows it as it is, after the reason rules. */
  reason: ExploreReason;
};

export type MoreLikeRequest = { target: Target; name?: string };

/**
 * Where the 3 ideas come from. Today a fixture answers; when `GET /explore` is on main a port that
 * calls it replaces the fixture and nothing else changes. It may fail or answer late: the tray then
 * simply does not show, the toast has already done its job.
 */
export interface MoreLikePort {
  moreLike(req: MoreLikeRequest): Promise<readonly AfterSaveItem[]>;
}

/** Why a tray closed. */
export type CloseWhy = "scroll" | "timeout" | "x" | "off" | "item" | "replaced";

/** The two things that are switched by the person and kept on the phone. */
export type AfterSaveSettings = {
  /** The tray itself. OFF by default until Q9 is answered; with it off only the toast shows. */
  trayOn: boolean;
};
export const DEFAULT_SETTINGS: AfterSaveSettings = { trayOn: false };

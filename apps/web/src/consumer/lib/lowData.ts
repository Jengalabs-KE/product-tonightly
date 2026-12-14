// Low-data switch on the web (plan/17 T50). One saved choice in this browser, usable signed out.
// The person's choice always wins: "on" or "off". With no choice, the browser's own save-data
// signal (Save-Data header, or navigator.connection.saveData) turns it on. Off is the default.
// The page script in app/layout.tsx applies the result to <html data-low-data> before first paint.

export const LOW_DATA_KEY = "tn.low-data";
export type LowDataChoice = "on" | "off" | null;

/** The choice from saved text. Anything else is no choice. */
export function parseChoice(raw: string | null | undefined): LowDataChoice {
  return raw === "on" || raw === "off" ? raw : null;
}

/** Choice first; with none, the browser's save-data signal; otherwise off. */
export function resolveLowData(choice: LowDataChoice, saveData: boolean): boolean {
  if (choice === "on") return true;
  if (choice === "off") return false;
  return saveData;
}

type Conn = { saveData?: boolean };
export function saveDataSignal(nav: { connection?: Conn } | undefined = typeof navigator === "undefined" ? undefined : (navigator as unknown as { connection?: Conn })): boolean {
  return nav?.connection?.saveData === true;
}

export function readChoice(store: Pick<Storage, "getItem"> | undefined = safeStorage()): LowDataChoice {
  try {
    return parseChoice(store?.getItem(LOW_DATA_KEY));
  } catch {
    return null;
  }
}

/** Saves the choice ("on", "off") or clears it (null, "follow my browser"). */
export function writeChoice(choice: LowDataChoice, store: Pick<Storage, "setItem" | "removeItem"> | undefined = safeStorage()): void {
  try {
    if (choice === null) store?.removeItem(LOW_DATA_KEY);
    else store?.setItem(LOW_DATA_KEY, choice);
  } catch {
    // storage off: the choice lasts this page
  }
}

function safeStorage(): Storage | undefined {
  try {
    return typeof localStorage === "undefined" ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

/** Is low data on now, for this browser. */
export function lowDataNow(): boolean {
  return resolveLowData(readChoice(), saveDataSignal());
}

/** Writes the result onto <html>, so CSS and components can read it. */
export function applyLowData(on: boolean, root: { dataset: DOMStringMap } = document.documentElement): void {
  if (on) root.dataset.lowData = "on";
  else delete root.dataset.lowData;
  window.dispatchEvent(new Event("tn-low-data"));
}

/** Runs in <head> before first paint. The same rule as `lowDataNow`, as plain text. */
export const LOW_DATA_SCRIPT = `try{var c=localStorage.getItem("${LOW_DATA_KEY}");var s=!!(navigator.connection&&navigator.connection.saveData);if(c==="on"||(c!=="off"&&s))document.documentElement.dataset.lowData="on"}catch(e){}`;

/**
 * Does a list or card draw its photo? Never with low data on (the art stands in; the photo loads
 * only when the item is opened), never without a source, and never after the photo failed to load
 * or the route refused it as too heavy.
 */
export function showListPhoto(src: string | null | undefined, lowData: boolean, failed: boolean): boolean {
  return Boolean(src) && !lowData && !failed;
}

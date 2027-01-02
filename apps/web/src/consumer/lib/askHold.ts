// A question to Tilly on its way to the Ask page. It waits in this tab under a number, and the address carries only
// the number (/ask?h=...): no question stands in an address, in the browser's history or in a log. A reload, Back and
// the way through sign-in find it again. It goes with the tab, with a sign-out and with a "Not now". A sign-in that ends
// by itself leaves it (session/browserKeys.ts), for its own person only: it is shown to nobody else, and goes when
// somebody else signs in.
// The field of every page's top bar uses this: keep it small.

const KEY = "tonightly.ask.held";
const MOST = 10;
/** The letters of a question that are kept. */
const LONGEST = 200;

/** `owner`: the account that asked it, none for a visitor. The next person at this browser does not get it. */
export interface HeldQuestion { id: string; text: string; owner?: string | null }

let here: HeldQuestion[] | null = null; // for a browser that cannot keep it

function all(): HeldQuestion[] {
  if (here) return here;
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? "[]") as unknown;
    return Array.isArray(kept) ? (kept as HeldQuestion[]) : [];
  } catch {
    return [];
  }
}

function keep(list: HeldQuestion[]) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    here = list;
  }
}

/** Who is signed in as the question is asked: the sign-in may end before the Ask page has drawn. */
function asker(): string | null {
  try {
    return (JSON.parse(localStorage.getItem("tn.session.v1") ?? "{}") as { user?: { id?: string } }).user?.id ?? null;
  } catch {
    return null;
  }
}

const others = (id: string) => all().filter((q) => q.id !== id);

/** Holds the question and gives the address of the Ask page that finds it. */
export function holdQuestion(text: string, id = Math.random().toString(36).slice(2, 10), owner: string | null = asker()): string {
  keep([...others(id), { id, text: text.trim().slice(0, LONGEST), owner }].slice(-MOST));
  return `/ask?h=${id}`;
}

/** The question with one of Tilly's own words at its end. Where both are too long, the question loses whole words from its
 * end: without hers the same question would go again. */
export function withWord(text: string, word: string): string {
  const room = Math.max(0, LONGEST - word.length - 2);
  const asked = text.trim();
  const kept = asked.length <= room ? asked : asked.slice(0, room + 1).replace(/\s*\S*$/, "") || asked.slice(0, room);
  return `${kept.replace(/[\s,]+$/, "")}, ${word}`;
}

export const heldQuestion = (id: string | null): HeldQuestion | null => all().find((q) => q.id === id) ?? null;

/** Its words go. The number stays, so the Ask page does not call it lost. */
export const dropQuestion = (id: string) => keep([...others(id), { id, text: "" }]);

/** Somebody signed in: what another person asked goes from this tab, seen by nobody. */
export function keepOnlyOf(userId: string) {
  for (const q of all()) if (q.owner && q.owner !== userId) dropQuestion(q.id);
}

/** The Ask field somebody has typed in since the last question was sent, on a slow line: the page that comes keeps the
 * letters and the focus. */
export const typed: { field: HTMLInputElement | null } = { field: null };

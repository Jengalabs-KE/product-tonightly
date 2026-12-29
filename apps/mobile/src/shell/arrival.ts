/**
 * Where a link or a tapped notification lands, when the person is not ready for it: not signed in, on their first
 * open, or half-way through sign-up. The rule is one table (`land`). A link that cannot open yet is kept, and
 * opens over Today once sign-in or sign-up is done, so an invite ends at its plan.
 */
import { usePathname } from "expo-router";
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { readKeptLink } from "@/src/features/explore/saveLink/kept";
import { mustAskTerms } from "@/src/features/onboarding/terms";
import type { Kv } from "./kv";
import { pathFromLink, saveLinkPath } from "./links";
import { RETURN_KEY, type Prefs } from "./prefs";
import type { SessionState } from "./session";
import { useShell } from "./Shell";

export type Who = "ready" | "signed-out" | "first-open" | "name" | "terms" | "taste";

/**
 * - `open`: a page anyone can see.
 * - `own`: a page that works, or says "Sign in", for someone signed out.
 * - `account`: a page with nothing to show without an account.
 */
type Kind = "open" | "own" | "account" | "home" | "sign-in";

function kindOf(path: string): Kind {
  if (/^\/(plan|crew)\/|^\/save-link/.test(path)) return "own";
  if (/^\/(party\/|parties$)/.test(path)) return "account";
  if (path === "/sign-in") return "sign-in";
  return path === "/tonight" ? "home" : "open";
}

const STEP = { "first-open": "/first-open", name: "/name", terms: "/agree", taste: "/taste" } as const;

/** The screen to show for a link, and whether the link waits for later. */
export function land(path: string, who: Who): { go: string; keep: boolean } {
  if (who === "ready") return { go: path, keep: false };
  const kind = kindOf(path);
  if (who !== "signed-out") return { go: STEP[who], keep: kind !== "home" && kind !== "sign-in" };
  if (kind === "account") return { go: "/welcome", keep: true };
  return { go: path, keep: kind === "own" };
}

export async function whoIs(s: SessionState, prefs: Prefs, kv: Kv): Promise<Who> {
  if (s.status !== "signedIn") return (await prefs.firstOpenSeen()) ? "signed-out" : "first-open";
  // Waiting to be deleted: nothing here to add, the start screen sends them to "Keep my account".
  if (s.user.deleteAt) return "ready";
  if (!s.user.firstName) return "name";
  if (await mustAskTerms(kv, s.user.id)) return "terms";
  return (await prefs.onboardingPendingFor()) === s.user.id ? "taste" : "ready";
}

/* ---- The link that waits, kept on the phone so it survives the app being closed to read a code. ---- */

export const RETURN_HOURS = 24;

/** The kept link, or null when there is none, it is stale, or it is not one of ours. */
export async function readReturn(kv: Kv): Promise<string | null> {
  try {
    const v = JSON.parse((await kv.get(RETURN_KEY)) ?? "null") as { path?: unknown; at?: unknown } | null;
    if (!v || typeof v.path !== "string" || typeof v.at !== "number" || Date.now() - v.at > RETURN_HOURS * 3600_000) return null;
    return v.path.startsWith("/save-link") ? saveLinkPath(v.path) : pathFromLink(v.path);
  } catch {
    return null;
  }
}

/** A page anyone can see never takes the place of an invite that is waiting. */
export async function keepReturn(kv: Kv, path: string): Promise<void> {
  if (kindOf(path) === "open") {
    const had = await readReturn(kv);
    if (had && kindOf(had) !== "open") return;
  }
  await kv.set(RETURN_KEY, JSON.stringify({ path, at: Date.now() })).catch(() => undefined);
}

export async function clearReturn(kv: Kv): Promise<void> {
  await kv.remove(RETURN_KEY).catch(() => undefined);
}

/**
 * Ends a sign-in, a sign-up or "Look around": `toToday` goes to Today, then the kept link opens over it. Someone still
 * without an account gets what they can see of it, and it stays kept for when they sign in.
 *
 * Someone who tapped "Sign in" on Save from a link goes back to that page last, on top. It opens bare: with the link in
 * the address the page would take that for a new share, and drop the place they had picked.
 */
export async function goOn(opts: { kv: Kv; signedIn: boolean; push: (path: string) => void; toToday: () => void }): Promise<void> {
  const to = await readReturn(opts.kv);
  const kind = to ? kindOf(to) : null;
  if (to && (opts.signedIn || kind === "open")) await clearReturn(opts.kv);
  const draft = opts.signedIn && (await readKeptLink(opts.kv)) !== null;
  opts.toToday();
  if (to && to !== "/tonight" && (opts.signedIn || kind !== "account") && !(draft && to.startsWith("/save-link"))) opts.push(to);
  if (draft) opts.push("/save-link");
}

/* ---- The link the start screen has to decide about (it started the app, or arrived while that screen was up). ---- */

let noted: string | null = null;
const listeners = new Set<() => void>();

export function noteLink(path: string | null): void {
  noted = path;
  for (const fn of listeners) fn();
}
export const dropLink = (): void => noteLink(null);
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
export const useNotedLink = (): string | null => useSyncExternalStore(subscribe, () => noted, () => noted);

/* ---- Links that reach a running app. ---- */

let handler: ((path: string) => Promise<string | null>) | null = null;

/** What the router should do with a link now: the screen to open, or null to stay. Null when the app is not up yet. */
export const linkHandler = () => handler;

/** The screens of sign-in and sign-up: someone on one of them is not thrown back to the start of it. */
const SIGN_UP_SCREENS: ReadonlySet<string> = new Set(["/first-open", "/welcome", "/phone", "/sign-in", "/code", "/name", "/agree", "/taste", "/needs", "/food-consent", "/moved"]);

/** For the root layout: the one way in for links and notification taps while the app runs. */
export function useArrivals(): (path: string) => Promise<string | null> {
  const { session, prefs, kv } = useShell();
  const pathname = usePathname();
  const on = useRef(pathname);
  useEffect(() => {
    on.current = pathname;
  }, [pathname]);
  const arrive = useCallback(
    async (path: string) => {
      // The start screen is still up: it takes this link over.
      if (on.current === "/") {
        noteLink(path);
        return null;
      }
      const who = await whoIs(session.getState(), prefs, kv);
      const { go, keep } = land(path, who);
      if (who === "ready") await clearReturn(kv);
      else if (keep) await keepReturn(kv, path);
      // The step that is open already is not opened a second time on top of itself.
      return who !== "ready" && ((who !== "signed-out" && go === on.current) || (keep && SIGN_UP_SCREENS.has(on.current))) ? null : go;
    },
    [session, prefs, kv],
  );
  useEffect(() => {
    handler = arrive;
    return () => {
      if (handler === arrive) handler = null;
    };
  }, [arrive]);
  return arrive;
}

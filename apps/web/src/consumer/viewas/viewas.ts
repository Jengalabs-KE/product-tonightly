// Staging "View as" switch (plan/19 item 1.6): a reviewer views a demo plan as the organiser, a
// friend or a guest. Only made-up demo people from apps/api/scripts/demo-plans.mjs, on fixed numbers
// in the reserved fake range. Nothing here works outside staging: the page and its routes answer 404
// (viewAsAllowed, read on the server per request), and the API only takes any-6-digit codes on staging.
import type { Client, ResponseOf } from "@tonightly/contracts";

export type ViewRole = "organiser" | "friend" | "guest";

/** The same people the demo plans script signs in (apps/api/scripts/demo-plans.mjs, DEMO_PEOPLE). */
export const DEMO_PEOPLE = {
  organiser: { phone: "+254000150001", firstName: "Plano (demo)" },
  friend: { phone: "+254000150002", firstName: "Voti (demo)" },
} as const;

/** Staging's seeded sign-in takes any 6 digits. */
export const DEMO_CODE = "123456";
/** With personal invite codes on (pt1) the demo people have no way in. */
export const VIEW_AS_CLOSED = "The demo people can't sign in while personal invite codes are on.";
export const TITLE_PREFIX = "Demo: ";

/** True only on staging. Read on the server at request time, never in the browser. */
export function viewAsAllowed(env: Record<string, string | undefined> = process.env): boolean {
  return env.TONIGHTLY_ENV === "staging";
}

/** A plan share-link code (the same shape the guest pages accept). */
export const LINK_CODE = /^[A-Za-z0-9_-]{6,16}$/;
export const isLinkCode = (code: unknown): code is string => typeof code === "string" && LINK_CODE.test(code);

/** The guest's httpOnly cookie for one link (apps/web/app/(guest)/_lib/guest/session.ts). */
export const guestCookieName = (code: string): string => `pgt_${code}`;

// What this browser is viewing as. Set only by the /view-as page; read by the "Viewing as" strip.
export const VIEW_AS_KEY = "tn.viewas.v1";

export interface ViewAs {
  role: ViewRole;
  /** The demo account signed in for organiser and friend; null for a guest (signed out). */
  userId: string | null;
}

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function store(): Store | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function readViewAs(s: Store | null = store()): ViewAs | null {
  try {
    const raw = s?.getItem(VIEW_AS_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<ViewAs>;
    if (v.role !== "organiser" && v.role !== "friend" && v.role !== "guest") return null;
    return { role: v.role, userId: typeof v.userId === "string" ? v.userId : null };
  } catch {
    return null;
  }
}

export function writeViewAs(v: ViewAs | null, s: Store | null = store()): void {
  try {
    if (v) s?.setItem(VIEW_AS_KEY, JSON.stringify(v));
    else s?.removeItem(VIEW_AS_KEY);
  } catch {
    // storage off: the strip just does not show
  }
}

/**
 * What the strip shows, given what was stored and who is signed in now. It is null (no strip) when
 * the switch was never used here, and also once the person signed out or in as someone else the
 * normal way: then `clear` says to forget the stored role.
 */
export function stripFor(
  stored: ViewAs | null,
  session: { status: "loading" | "signed-in" | "signed-out"; userId: string | null },
): { show: ViewRole | null; clear: boolean } {
  if (!stored || session.status === "loading") return { show: null, clear: false };
  if (stored.role === "guest") return session.status === "signed-out" ? { show: "guest", clear: false } : { show: null, clear: true };
  if (session.status === "signed-in" && session.userId === stored.userId) return { show: stored.role, clear: false };
  return { show: null, clear: true };
}

export const ROLE_WORDS: Record<ViewRole, string> = { organiser: "Organiser", friend: "Friend", guest: "Guest" };

export interface SwitchDeps {
  api: Pick<Client, "call">;
  signOut: () => Promise<void>;
  signedIn: (s: ResponseOf<"otpVerify">) => void;
  save?: (v: ViewAs | null) => void;
}

/**
 * Organiser or Friend: signs the earlier person out, then signs this browser in as the demo person
 * (seeded sign-in: any 6 digits) and remembers the role for the strip.
 */
export async function signInAs(role: "organiser" | "friend", deps: SwitchDeps): Promise<ResponseOf<"otpVerify">> {
  const save = deps.save ?? writeViewAs;
  const who = DEMO_PEOPLE[role];
  await deps.signOut();
  save(null);
  const start = await deps.api.call("otpStart", { body: { phone: who.phone } });
  // Never send the demo digits then: they would count as a wrong try.
  if (start.codeKind === "invite") throw new Error(VIEW_AS_CLOSED);
  const session = await deps.api.call("otpVerify", { body: { phone: who.phone, code: DEMO_CODE, platform: "web" } });
  deps.signedIn(session);
  save({ role, userId: session.user.id });
  return session;
}

/**
 * Guest: signs out, then goes to this site's /view-as/guest/<code>, which drops the link's guest
 * cookie (the browser cannot: it is httpOnly) and sends the reviewer on to /p/<code> as a new guest.
 * A code that is not a link code is refused and nothing changes.
 */
export async function openAsGuest(code: string, deps: Pick<SwitchDeps, "signOut" | "save"> & { go: (path: string) => void }): Promise<boolean> {
  if (!isLinkCode(code)) return false;
  const save = deps.save ?? writeViewAs;
  await deps.signOut();
  save({ role: "guest", userId: null });
  deps.go(`/view-as/guest/${code}`);
  return true;
}

/** One demo plan as the page lists it. */
export interface DemoPlan {
  id: string;
  title: string;
  stage: string;
  linkCode: string | null;
}

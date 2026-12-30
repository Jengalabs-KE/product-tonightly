import type { MovedPlan } from "@tonightly/contracts";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { accountClient, stillSignedIn } from "@/src/shell/api";
import { PLATFORM } from "@/src/shell/config";
import { accountKeys } from "@/src/shell/prefs";
import { useSession, useShell } from "@/src/shell/Shell";
import { AVOID_AREAS, EMPTY_DRAFT, type Draft } from "./model";
import { devicePermissions, type Permissions } from "./permissions";
import { ALL_MOVED, type NotMoved } from "./moveIn";
import type { PhoneSave } from "./phoneKept";
import type { SaveDeps } from "./save";

/**
 * Kept on the phone so a restart resumes: only the non-sensitive answers, under the account.
 * Food needs and the C-SEN answer live in memory only, so a restart never brings back a ticked
 * box (docs/legal/07: no pre-ticked boxes) and nothing sensitive waits in storage.
 */
const KEPT: Array<keyof Draft> = ["budget", "spendCap", "avoid", "areas", "tastes", "step"];

/** Which door the person came in by: Create account or Sign in (v3 keeps them apart). */
export type Flow = "signup" | "signin";

interface OnboardingCtx {
  draft: Draft;
  update(patch: Partial<Draft> | ((d: Draft) => Partial<Draft>)): void;
  /** The answers as they are now, also between two renders and for a page that was left while its save still runs. */
  latest(): Draft;
  flow: Flow;
  setFlow(f: Flow): void;
  /** The phone number typed on the sign-up or sign-in screen (kept in memory only). */
  phone: string | null;
  setPhone(p: string | null): void;
  /** When the terms box was ticked for the code that was sent (ISO time); null before that. Memory only. */
  termsTickedAt: string | null;
  setTermsTickedAt(t: string | null): void;
  /** When the next code may be sent (ms epoch). */
  resendAt: number;
  setResendAt(t: number): void;
  /**
   * Until when the code last sent counts as only just sent (ms epoch); 0 once it is used up. Apart from `resendAt`,
   * which a refused check moves too.
   */
  justSentUntil: number;
  setJustSentUntil(t: number): void;
  /** How long a code lasts, from the API's answer (seconds). */
  codeSeconds: number;
  /** The test group (pt1): nothing was texted; the person types their own invite code. */
  invite: boolean;
  setInvite(v: boolean): void;
  setCodeSeconds(s: number): void;
  /** What moved from this phone into the account at sign-in (for "Moved to your account"). */
  moved: PhoneSave[];
  setMoved(m: PhoneSave[]): void;
  /** Plans kept on this phone that are now real plans in the account. */
  movedPlans: MovedPlan[];
  setMovedPlans(m: MovedPlan[]): void;
  /** What stayed on the phone or was dropped, so the "Moved" page never says all moved when it did not. */
  notMoved: NotMoved;
  setNotMoved(n: NotMoved): void;
  /** Null while signed out (sign-in screens). */
  saveDeps: SaveDeps | null;
  /**
   * Runs this person's reads and saves of the food needs and limits one at a time, in the order asked, whichever
   * screen asked: a slow yes can never land after the no that followed it. Fails once someone else is signed in, also
   * when there was nothing to send, so what follows (going on to the next page) never happens to the next person.
   */
  inOrder<T>(work: () => Promise<T>): Promise<T>;
  permissions: Permissions;
  /** Time the person started, for the 60-second goal (dev log only). */
  startedAt: number;
  /** True once the saved draft (if any) has been read for this account. */
  loaded: boolean;
  reset(): Promise<void>;
}

const Ctx = createContext<OnboardingCtx | null>(null);

export function OnboardingProvider({ children, permissions = devicePermissions }: { children: ReactNode; permissions?: Permissions }) {
  const { api, analytics, kv, session: store } = useShell();
  const session = useSession();
  const userId = session.status === "signedIn" ? session.user.id : null;
  // The answers with whose they are: a change that arrives after someone else signed in is dropped.
  const [held, setHeld] = useState<{ of: string | null; draft: Draft }>({ of: userId, draft: EMPTY_DRAFT });
  const draft = held.of === userId ? held.draft : EMPTY_DRAFT;
  // The same answers with every change in them at once. Changed only together with `held`.
  const now = useRef(held);
  useLayoutEffect(() => {
    if (now.current.of !== userId) now.current = { of: userId, draft: EMPTY_DRAFT };
  }, [userId]);
  const latest = useCallback(() => (now.current.of === userId ? now.current.draft : EMPTY_DRAFT), [userId]);
  const [phone, setPhone] = useState<string | null>(null);
  const [termsTickedAt, setTermsTickedAt] = useState<string | null>(null);
  const [resendAt, setResendAt] = useState(0);
  const [justSentUntil, setJustSentUntil] = useState(0);
  const [flow, setFlow] = useState<Flow>("signup");
  const [codeSeconds, setCodeSeconds] = useState(300);
  const [invite, setInvite] = useState(false);
  const [moved, setMoved] = useState<PhoneSave[]>([]);
  const [movedPlans, setMovedPlans] = useState<MovedPlan[]>([]);
  const [notMoved, setNotMoved] = useState<NotMoved>(ALL_MOVED);
  const [startedAt] = useState(() => Date.now());
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  // A different account (or none): start empty (React's "adjust state on change" pattern).
  if (held.of !== userId) {
    if (held.of !== null) {
      setMoved([]);
      setMovedPlans([]);
      setNotMoved(ALL_MOVED);
      // Signing in over another session is still on the code screen, which needs its number.
      if (userId === null) {
        setPhone(null);
        setTermsTickedAt(null);
      }
    }
    setHeld({ of: userId, draft: EMPTY_DRAFT });
  }
  // Answers changed before the saved draft arrived win over it.
  const touched = useRef(new Set<keyof Draft>());

  useEffect(() => {
    if (!userId) return;
    let live = true;
    touched.current = new Set();
    void kv
      .get(accountKeys.onboardingDraft(userId))
      .then((raw) => {
        if (!live || !raw) return;
        const saved = JSON.parse(raw) as Partial<Draft>;
        const kept = Object.fromEntries(KEPT.filter((k) => k in saved && !touched.current.has(k)).map((k) => [k, saved[k]]));
        // An earlier build offered areas that plans cannot check.
        if (kept.avoid) kept.avoid = (kept.avoid as string[]).filter((k) => AVOID_AREAS.some((a) => a.slug === k));
        const withKept = (h: { of: string | null; draft: Draft }) => (h.of === userId ? { of: h.of, draft: { ...h.draft, ...kept } } : h);
        now.current = withKept(now.current);
        setHeld(withKept);
      })
      .catch(() => undefined)
      .finally(() => {
        if (live) setLoadedFor(userId);
      });
    return () => {
      live = false;
    };
  }, [kv, userId]);

  const update = useCallback(
    (patch: Partial<Draft> | ((d: Draft) => Partial<Draft>)) => {
      if (now.current.of === userId) {
        const cur = now.current.draft;
        now.current = { of: userId, draft: { ...cur, ...(typeof patch === "function" ? patch(cur) : patch) } };
      }
      setHeld((h) => {
        if (h.of !== userId) return h;
        const cur = h.draft;
        const p = typeof patch === "function" ? patch(cur) : patch;
        for (const k of Object.keys(p) as Array<keyof Draft>) touched.current.add(k);
        const next = { ...cur, ...p };
        if (userId) {
          const kept = Object.fromEntries(KEPT.map((k) => [k, next[k]]));
          void kv.set(accountKeys.onboardingDraft(userId), JSON.stringify(kept)).catch(() => undefined);
        }
        return { of: h.of, draft: next };
      });
    },
    [kv, userId],
  );

  const reset = useCallback(async () => {
    if (now.current.of === userId) now.current = { of: userId, draft: EMPTY_DRAFT };
    setHeld((h) => (h.of === userId ? { of: h.of, draft: EMPTY_DRAFT } : h));
    if (userId) await kv.remove(accountKeys.onboardingDraft(userId)).catch(() => undefined);
  }, [kv, userId]);

  // For this account only: a save still waiting when someone else signs in is never sent in their name.
  const saveDeps = useMemo<SaveDeps | null>(
    () => (userId ? { api: accountClient(store, api, userId), analytics, kv, surface: `${PLATFORM}.onboarding`, userId } : null),
    [store, api, analytics, kv, userId],
  );
  const line = useRef<{ of: string | null; last: Promise<unknown> }>({ of: null, last: Promise.resolve() });
  const inOrder = useCallback(
    <T,>(work: () => Promise<T>): Promise<T> => {
      const before = line.current.of === userId ? line.current.last : Promise.resolve();
      const mine = async () => {
        stillSignedIn(store, userId);
        const done = await work();
        stillSignedIn(store, userId);
        return done;
      };
      const next = before.then(mine, mine);
      line.current = { of: userId, last: next.catch(() => undefined) };
      return next;
    },
    [store, userId],
  );

  const value = useMemo<OnboardingCtx>(
    () => ({
      draft,
      update,
      latest,
      flow,
      setFlow,
      codeSeconds,
      invite,
      setInvite,
      setCodeSeconds,
      moved,
      setMoved,
      movedPlans,
      setMovedPlans,
      notMoved,
      setNotMoved,
      phone,
      setPhone,
      termsTickedAt,
      setTermsTickedAt,
      resendAt,
      setResendAt,
      justSentUntil,
      setJustSentUntil,
      saveDeps,
      inOrder,
      permissions,
      startedAt,
      loaded: userId !== null && loadedFor === userId,
      reset,
    }),
    [draft, update, latest, flow, codeSeconds, invite, moved, movedPlans, notMoved, phone, termsTickedAt, resendAt, justSentUntil, saveDeps, inOrder, permissions, startedAt, reset, userId, loadedFor],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useOnboarding(): OnboardingCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useOnboarding outside OnboardingProvider");
  return v;
}

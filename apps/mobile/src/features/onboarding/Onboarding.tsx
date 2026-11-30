import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { PLATFORM } from "@/src/shell/config";
import { useShell } from "@/src/shell/Shell";
import { EMPTY_DRAFT, type Draft } from "./model";
import { devicePermissions, type Permissions } from "./permissions";
import type { SaveDeps } from "./save";

const DRAFT = "tonightly.onboarding.draft";

interface OnboardingCtx {
  draft: Draft;
  update(patch: Partial<Draft> | ((d: Draft) => Partial<Draft>)): void;
  /** The phone number typed on the sign-in screen (kept in memory only). */
  phone: string | null;
  setPhone(p: string | null): void;
  /** When the next code may be sent (ms epoch). */
  resendAt: number;
  setResendAt(t: number): void;
  saveDeps: SaveDeps;
  permissions: Permissions;
  /** Time the person started, for the 60-second goal (dev log only). */
  startedAt: number;
  reset(): Promise<void>;
}

const Ctx = createContext<OnboardingCtx | null>(null);

/** Holds the answers while the person moves through the steps; kept in the keychain so a restart resumes. */
export function OnboardingProvider({ children, permissions = devicePermissions }: { children: ReactNode; permissions?: Permissions }) {
  const { api, analytics, kv } = useShell();
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [phone, setPhone] = useState<string | null>(null);
  const [resendAt, setResendAt] = useState(0);
  const [startedAt] = useState(() => Date.now());

  useEffect(() => {
    let live = true;
    void kv
      .get(DRAFT)
      .then((raw) => {
        if (!live || !raw) return;
        const d = JSON.parse(raw) as Partial<Draft>;
        setDraft((cur) => ({ ...cur, ...d }));
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [kv]);

  const update = useCallback(
    (patch: Partial<Draft> | ((d: Draft) => Partial<Draft>)) => {
      setDraft((cur) => {
        const next = { ...cur, ...(typeof patch === "function" ? patch(cur) : patch) };
        void kv.set(DRAFT, JSON.stringify(next)).catch(() => undefined);
        return next;
      });
    },
    [kv],
  );

  const reset = useCallback(async () => {
    setDraft(EMPTY_DRAFT);
    await kv.remove(DRAFT).catch(() => undefined);
  }, [kv]);

  const value = useMemo<OnboardingCtx>(
    () => ({
      draft,
      update,
      phone,
      setPhone,
      resendAt,
      setResendAt,
      saveDeps: { api, analytics, kv, surface: `${PLATFORM}.onboarding` },
      permissions,
      startedAt,
      reset,
    }),
    [draft, update, phone, resendAt, api, analytics, kv, permissions, startedAt, reset],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useOnboarding(): OnboardingCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useOnboarding outside OnboardingProvider");
  return v;
}

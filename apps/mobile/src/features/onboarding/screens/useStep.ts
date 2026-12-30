import { useFocusEffect, useRouter } from "expo-router";
import { createElement, useCallback, useEffect, type ComponentType } from "react";
import { useSession } from "@/src/shell/Shell";
import { useOnboarding } from "../Onboarding";
import type { SignUpStep } from "../step";

/** A step that starts afresh for each person: no tick, name or answer still on the page passes to the next one. */
export function perPerson(Step: ComponentType): ComponentType {
  return function PerPerson() {
    const s = useSession();
    return createElement(Step, { key: s.status === "signedIn" ? s.user.id : "out" });
  };
}

/** The sign-up steps need an account: if the session ends (signed out elsewhere, expired), back to Welcome. */
export function useSignedInGuard() {
  const router = useRouter();
  const status = useSession().status;
  useEffect(() => {
    if (status === "signedOut") {
      if (router.canDismiss()) router.dismissAll();
      router.replace("/welcome");
    }
  }, [router, status]);
}

/**
 * Notes the sign-up page on screen, so an app closed half-way opens there again (shell/Gate.tsx). Only once the kept
 * answers are read: a note written before that would take their place.
 */
export function useStepNote(step: SignUpStep | null) {
  const { loaded, update } = useOnboarding();
  useFocusEffect(useCallback(() => {
    if (loaded && step) update({ step });
  }, [loaded, step, update]));
}

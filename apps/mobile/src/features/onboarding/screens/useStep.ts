import { useRouter } from "expo-router";
import { createElement, useEffect, type ComponentType } from "react";
import { useSession } from "@/src/shell/Shell";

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

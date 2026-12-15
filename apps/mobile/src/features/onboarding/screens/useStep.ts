import { useRouter } from "expo-router";
import { useEffect } from "react";
import { useSession } from "@/src/shell/Shell";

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

import { hadSession } from "./SessionProvider";

const HAD_KEY = "tn.had.v1"; // written by SessionProvider.tsx
let stillEnded = false; // for a browser that blocks storage

/** Did the last sign-in in this browser end by itself, and not by a chosen sign-out? Then a page that would use
 * the person's saved needs must say that it does not. Ask it only when nobody is signed in. */
export function signInEnded(): boolean {
  try {
    return hadSession || stillEnded || !!localStorage.getItem(HAD_KEY);
  } catch {
    return hadSession || stillEnded;
  }
}

/** After `signOut` only cleared a sign-in that the API no longer takes: that was not the person's choice. */
export function keepSignInEnded() {
  try {
    localStorage.setItem(HAD_KEY, "1");
  } catch {
    stillEnded = true;
  }
}

/**
 * What the app keeps in memory outside its pages belongs to the person signed in. Each such store says here how it is
 * thrown away; the session store does it the moment the person leaves (signed out, session ended, account deleted, or
 * someone else signed in), before any page hears of it. shell/__tests__/onePersonStores.test.ts lists every store.
 * Loads no screen, so the session store can use it.
 */
const clears = new Set<() => void>();

/** Called once, where the store is made. */
export function forgetWithPerson(clear: () => void): void {
  clears.add(clear);
}

/** Everything goes, also when one of them fails. */
export function forgetPerson(): void {
  for (const clear of clears) {
    try {
      clear();
    } catch (e) {
      console.error("Something kept in memory was not cleared", e);
    }
  }
}

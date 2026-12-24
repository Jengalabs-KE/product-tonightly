import { createContext, Fragment, useContext, useState, useSyncExternalStore, type ReactElement, type ReactNode } from "react";
import { useShell } from "./Shell";

/** Goes up each time a person leaves this phone. Signing in from signed out changes nothing: a visitor keeps their page. */
export function useTimesLeft(): number {
  const { session } = useShell();
  return useSyncExternalStore(session.subscribe, session.timesLeft, session.timesLeft);
}

const Own = createContext(true);

/**
 * False on a page that somebody else opened. Its address may hold their words (a question, a shared link): those are
 * then not used.
 */
export const useOwnPage = (): boolean => useContext(Own);

/** What is inside starts afresh when the person leaves: nothing read, typed or chosen stays, and late answers find no page. */
export function OnePerson({ children }: { children: ReactNode }) {
  const left = useTimesLeft();
  const [opened] = useState(left);
  return (
    <Own.Provider value={opened === left}>
      <Fragment key={left}>{children}</Fragment>
    </Own.Provider>
  );
}

/**
 * Not started afresh here: the two groups hold pages that each do (their own navigators use this layout too), and
 * settings starts each of its pages afresh itself, because one has something to say after the session has ended. The
 * code page is still at work when the session changes: it moves what was kept on the phone, then opens the next page.
 */
const OWN_WAY: ReadonlySet<string> = new Set(["(tabs)", "(onboarding)", "settings", "code"]);

/** The `screenLayout` of every navigator, so a new page is one person's without doing anything for it. */
export function onePersonPage({ route, children }: { route: { name: string }; children: ReactElement }): ReactElement {
  return OWN_WAY.has(route.name) ? children : <OnePerson>{children}</OnePerson>;
}

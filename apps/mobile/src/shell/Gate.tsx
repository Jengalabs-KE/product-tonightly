import { Redirect, usePathname, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { clearReturn, dropLink, keepReturn, land, readReturn, useNotedLink, whoIs } from "./arrival";
import { mustAskTerms, sendTerms } from "@/src/features/onboarding/terms";
import { accountClient } from "./api";
import { useSession, useShell } from "./Shell";

export type GateTarget = "/first-open" | "/name" | "/taste" | "/tonight" | "/settings?page=delete";

/**
 * Where the app opens: "Keep my account" for an account waiting to be deleted (nothing else works
 * for it), the first-open moment once, the rest of sign-up for an account that left half-way, else Tonight.
 * No name means the name step, whatever the mark on this phone says (signing out removes it); with a name, the mark
 * means the taste pick.
 */
export async function decideStart(opts: {
  firstOpenSeen: boolean;
  signedInUserId: string | null;
  pendingFor: string | null;
  hasName?: boolean;
  deletionPending?: boolean;
}): Promise<GateTarget> {
  if (opts.signedInUserId && opts.deletionPending) return "/settings?page=delete";
  if (opts.signedInUserId && !opts.hasName) return "/name";
  if (opts.signedInUserId && opts.pendingFor === opts.signedInUserId) return "/taste";
  if (!opts.firstOpenSeen && !opts.signedInUserId) return "/first-open";
  return "/tonight";
}

export function Gate() {
  const { prefs, kv } = useShell();
  const session = useSession();
  const link = useNotedLink();
  const [to, setTo] = useState<string | null>(null);
  // A link has been answered: nothing decides over it.
  const linked = useRef(false);
  const userId = session.status === "signedIn" ? session.user.id : null;
  const hasName = session.status === "signedIn" && !!session.user.firstName;
  const deletionPending = session.status === "signedIn" && !!session.user.deleteAt;
  useEffect(() => {
    if (session.status === "loading" || linked.current) return;
    let live = true;
    void (async () => {
      const [seen, pending, who] = await Promise.all([prefs.firstOpenSeen(), prefs.onboardingPendingFor(), whoIs(session, prefs)]);
      let target: string = await decideStart({ firstOpenSeen: seen, signedInUserId: userId, pendingFor: pending, hasName, deletionPending });
      // Waiting to be deleted: "Keep my account" first, whatever was asked for.
      const kept = !deletionPending && !link && who === "ready" && userId ? await readReturn(kv) : null;
      if (!deletionPending && link) {
        const { go, keep } = land(link, who);
        if (who === "ready") await clearReturn(kv);
        else if (keep) await keepReturn(kv, link);
        target = go;
      } else if (kept) {
        target = kept;
      }
      if (!live) return;
      // Cleared only once it is really on its way.
      if (kept) void clearReturn(kv);
      setTo(target);
      if (link) {
        linked.current = true;
        dropLink();
      }
    })();
    return () => {
      live = false;
    };
    // `session` changes with the values below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefs, kv, link, session.status, userId, hasName, deletionPending]);
  if (!to) return null;
  return <Redirect href={to as never} />;
}

/** Where an account with no name may be: the start screen and the code screen (each sends it on), the name step, and
 * settings, for what someone must reach without a name (the web leaves its privacy page open too). */
const OPEN_WITHOUT_NAME: ReadonlySet<string> = new Set(["/", "/code", "/name", "/settings"]);

/** The web's NameGate, for the ways in that do not pass the start screen: a link, a tapped notification, Back. */
export function useNameGate() {
  const router = useRouter();
  const path = usePathname();
  const s = useSession();
  const unnamed = s.status === "signedIn" && !s.user.firstName && !s.user.deleteAt;
  useEffect(() => {
    if (unnamed && !OPEN_WITHOUT_NAME.has(path)) router.replace("/name");
  }, [unnamed, path, router]);
}

/**
 * An account that was waiting to be deleted has just been kept. If its sign-in said that the API has no answer to the
 * terms, it is asked now, on the same screen as any other account (Agree.tsx). A tick from before goes to the API.
 */
export function useKeptAccountTerms() {
  const router = useRouter();
  const { api, kv, session } = useShell();
  const s = useSession();
  const user = s.status === "signedIn" ? s.user : null;
  const id = user?.id ?? null;
  const leaving = !!user?.deleteAt;
  const named = !!user?.firstName;
  const was = useRef<string | null>(null);
  useEffect(() => {
    const kept = !leaving && id !== null && was.current === id;
    was.current = leaving ? id : null;
    if (!kept) return;
    void (async () => {
      const ask = await mustAskTerms(kv, id);
      if (session.accountId() !== id) return;
      if (!ask) return sendTerms(accountClient(session, api, id), kv, id);
      // With no name yet, the name step asks.
      if (named) router.push("/agree");
    })();
  }, [id, leaving, named, api, kv, session, router]);
}

import { Redirect, usePathname, useRouter } from "expo-router";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { clearReturn, dropLink, keepReturn, land, readReturn, useNotedLink, whoIs } from "./arrival";
import { saveStore } from "@/src/features/explore/hub/saves";
import { noteSavesRetry } from "@/src/features/onboarding/leftOnPhone";
import { movePhoneSaves } from "@/src/features/onboarding/phoneKept";
import { readStep, STEP_PAGES, type SignUpStep } from "@/src/features/onboarding/step";
import { checkTerms, mustAskTerms, onTermsAsking, sendTerms, termsAsking } from "@/src/features/onboarding/terms";
import type { Client } from "@tonightly/contracts";
import { accountClient } from "./api";
import type { Kv } from "./kv";
import { useSession, useShell } from "./Shell";

export type GateTarget = "/first-open" | "/name" | "/agree" | "/taste" | "/needs" | "/moved" | "/tonight" | "/settings?page=delete";

/**
 * Where the app opens: "Keep my account" for an account waiting to be deleted (nothing else works
 * for it), the first-open moment once, the rest of sign-up for an account that left half-way, else Tonight.
 * No name means the name step, whatever the mark on this phone says (signing out removes it); with a name, the mark
 * means the taste pick, or the later step the sign-up was closed at. An account that the API had no answer to the terms
 * from is asked before that.
 */
export async function decideStart(opts: {
  firstOpenSeen: boolean;
  signedInUserId: string | null;
  pendingFor: string | null;
  hasName?: boolean;
  askTerms?: boolean;
  deletionPending?: boolean;
  step?: SignUpStep;
}): Promise<GateTarget> {
  if (opts.signedInUserId && opts.deletionPending) return "/settings?page=delete";
  if (opts.signedInUserId && !opts.hasName) return "/name";
  if (opts.signedInUserId && opts.askTerms) return "/agree";
  if (opts.signedInUserId && opts.pendingFor === opts.signedInUserId) return STEP_PAGES[opts.step ?? "taste"];
  if (!opts.firstOpenSeen && !opts.signedInUserId) return "/first-open";
  return "/tonight";
}

/** The hearts follow once something moved. What fails again stays on the phone for the next opening. */
async function retrySaves(api: Client, kv: Kv, userId: string, still: () => boolean): Promise<void> {
  try {
    if ((await movePhoneSaves(api, kv, still)).moved.length > 0) await saveStore.reload(api, userId);
  } catch {
    // Tried again at the next opening.
  }
}

export function Gate() {
  const { prefs, kv, api, session: store } = useShell();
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
      // Nothing noted here, or "ask": the API may know better. The name step reads the note too.
      if (userId && !deletionPending) await checkTerms(accountClient(store, api, userId), kv, userId);
      if (!live) return;
      const [seen, pending, who] = await Promise.all([prefs.firstOpenSeen(), prefs.onboardingPendingFor(), whoIs(session, prefs, kv)]);
      const step = userId && pending === userId ? await readStep(kv, userId) : undefined;
      let target: string = await decideStart({ firstOpenSeen: seen, signedInUserId: userId, pendingFor: pending, hasName, askTerms: who === "terms", deletionPending, step });
      // A save that did not move at sign-up or sign-in is tried again. Only for an account with its name and its answer
      // to the terms: nothing moves into any other.
      if (userId && !deletionPending && (who === "ready" || who === "taste")) noteSavesRetry(kv, retrySaves(accountClient(store, api, userId), kv, userId, () => store.accountId() === userId));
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
  }, [prefs, kv, api, store, link, session.status, userId, hasName, deletionPending]);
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

/** The same for an account with a name that left the terms step without an answer: the step itself is open too, and so is
 * settings, for what someone must reach without agreeing. */
const OPEN_WITHOUT_TERMS: ReadonlySet<string> = new Set([...OPEN_WITHOUT_NAME, "/agree"]);

/** Back to the terms step from any other page, until the box is ticked. The API is asked first, once for each opening; with
 * no answer from it, what the phone noted decides, so it needs no connection. True while the API is asked: the page is
 * covered then (RootLayout.tsx), so nothing is typed on it that the step would take away. */
export function useTermsGate(): boolean {
  const router = useRouter();
  const path = usePathname();
  const { api, kv, session } = useShell();
  const s = useSession();
  const id = s.status === "signedIn" && s.user.firstName && !s.user.deleteAt ? s.user.id : null;
  useEffect(() => {
    if (!id || OPEN_WITHOUT_TERMS.has(path)) return;
    let live = true;
    void (async () => {
      await checkTerms(accountClient(session, api, id), kv, id);
      if ((await mustAskTerms(kv, id)) && live && session.accountId() === id) router.replace("/agree");
    })();
    return () => {
      live = false;
    };
  }, [id, path, api, kv, session, router]);
  return useSyncExternalStore(onTermsAsking, () => termsAsking(id), () => false) && !OPEN_WITHOUT_TERMS.has(path);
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
      const mine = accountClient(session, api, id);
      // Agreed on another device since: the API says so.
      if (await mustAskTerms(kv, id)) await checkTerms(mine, kv, id);
      const ask = await mustAskTerms(kv, id);
      if (session.accountId() !== id) return;
      if (!ask) return sendTerms(mine, kv, id);
      // With no name yet, the name step asks.
      if (named) router.push("/agree");
    })();
  }, [id, leaving, named, api, kv, session, router]);
}

"use client";
// "Viewing as: <role> · switch". Shown only in a browser where the staging /view-as switch was used,
// and only while that demo person (or the signed-out guest) is still who is here. A normal sign-out,
// or signing in as someone else, clears it. Reads no server setting: for everyone else it is nothing.
import { useEffect, useState } from "react";
import { useSession } from "../session/SessionProvider";
import { readViewAs, ROLE_WORDS, stripFor, writeViewAs, type ViewRole } from "./viewas";

export function ViewingAsStrip() {
  const { state } = useSession();
  const [show, setShow] = useState<ViewRole | null>(null);

  useEffect(() => {
    // localStorage exists only in the browser: read after mount so the first render is empty.
    const s = stripFor(readViewAs(), { status: state.status, userId: state.me?.id ?? null });
    if (s.clear) writeViewAs(null);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setShow(s.show);
  }, [state]);

  return <ViewingAsBar role={show} />;
}

// Inline, so the strip needs no change to the shared stylesheet.
const STRIP = {
  padding: "var(--space-3) var(--space-4)",
  background: "var(--surface-2)",
  borderBottom: "1px solid var(--line)",
  color: "var(--text)",
  fontFamily: "var(--font-body)",
  fontSize: 14,
  textAlign: "center",
} as const;

/** The bar itself; nothing at all without a role. */
export function ViewingAsBar({ role }: { role: ViewRole | null }) {
  if (!role) return null;
  return (
    <div role="status" style={STRIP}>
      Viewing as: {ROLE_WORDS[role]} · <a href="/view-as" style={{ color: "var(--primary)" }}>switch</a>
    </div>
  );
}

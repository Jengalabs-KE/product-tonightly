"use client";
// The reactions under one Take on its own page: counts for everyone; signed in, tap to react or take
// it back (never on your own Take; the friends-only ones need a mutual follow, the API checks).
import { useEffect, useState } from "react";
import { Chip, Notice } from "@tonightly/ui-web";
import { reactionChips, withReaction, type ReactionKind } from "../_lib/feed";
import type { Take } from "../_lib/takes";
import { useTakesCalls } from "./useTakesCalls";

export function ReactionsBar({ initial }: { initial: Take }) {
  const { calls, signedIn } = useTakesCalls();
  const [take, setTake] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  // The page is drawn signed out, so it does not know if the Take is yours: no taps until we do.
  const [fresh, setFresh] = useState(false);
  useEffect(() => {
    if (!signedIn) return;
    let gone = false;
    calls.take(initial.id).then((r) => { if (!gone) { setTake(r.take); setFresh(true); } }, () => undefined);
    return () => { gone = true; };
  }, [calls, initial.id, signedIn]);

  const react = async (kind: ReactionKind, on: boolean) => {
    setError(null);
    setTake((t) => withReaction(t, kind, on));
    try {
      const summary = await calls.react(take.id, kind, on);
      setTake((t) => ({ ...t, reactions: summary }));
    } catch (e) {
      setTake((t) => withReaction(t, kind, !on));
      setError(e instanceof Error ? e.message : "That didn't work on our side.");
    }
  };
  const chips = reactionChips(take, signedIn && fresh);
  if (!chips.length) return null;
  return (
    <div className="c-stack" style={{ gap: "0.5rem" }}>
      <div className="c-wrap-row" role="group" aria-label="Reactions" data-testid="take-reactions">
        {chips.map((c) => (
          <Chip key={c.kind} size="sm" icon={c.icon} selected={c.on} disabled={!c.canTap} onClick={c.canTap ? () => void react(c.kind, !c.on) : undefined}>
            {c.count ? `${c.label} ${c.count}` : c.label}
          </Chip>
        ))}
      </div>
      {!signedIn ? <p className="tn-t-caption">Sign in to react.</p> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </div>
  );
}

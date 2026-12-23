"use client";
// "Are you 18 or older?" for someone who signed up before the tick was saved, or joined from a plan link.
// 18+ places need everyone's answer, so it sits on their plans. It is about them alone: only they see it,
// and nothing here says whether anyone else has answered. Loaded on demand (RequireSignIn, and the link plan page), to keep pages light.
import { useEffect, useState } from "react";
import type { Client, Me } from "@tonightly/contracts";
import { Button, Notice, Text } from "@tonightly/ui-web";

/** Said here too: the plan pages' own kit clears the look of any button that is not its own. */
const PILL = { padding: "0 0.875rem", fontWeight: 600 };
const YES = { ...PILL, background: "var(--primary)", color: "var(--on-primary)" };

/** Accounts that tapped "Not now": quiet until the page is loaded again. */
const notNow = new Set<string>();

export default function AgeAsk({ userId, call, onMe }: { userId: string; call: Client["call"]; onMe?: (me: Me) => void }) {
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (notNow.has(userId)) return;
    let live = true;
    // What this browser holds can be old: they may have answered on their phone.
    call("getMe").then((me) => {
      if (!live || me.id !== userId) return;
      if (me.declared18Plus) onMe?.(me);
      // No name yet: the name step comes first, and its box asks this.
      else if (me.firstName && !me.deleteAt) setShow(true);
    }, () => undefined);
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per account
  }, [userId]);

  if (!show) return null;
  const yes = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const me = await call("updateMe", { body: { declared18Plus: true } });
      setShow(false);
      onMe?.(me);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  const later = () => {
    notNow.add(userId);
    setShow(false);
  };
  return (
    <section aria-label="Are you 18 or older?" data-testid="age-ask" style={{ maxWidth: 720, margin: "0.75rem auto", padding: "0 var(--gutter, 0px)" }}>
      <Notice>
        <Text variant="label" as="p">Are you 18 or older?</Text>
        <Text variant="caption" color="text-2" as="p">You haven&apos;t told us yet. Until you do, 18+ bars and clubs can&apos;t be picked for plans you&apos;re in. Only you see this.</Text>
        {failed ? <p role="alert" className="tn-t-caption">That didn&apos;t save. Try again.</p> : null}
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginTop: "0.5rem" }}>
          <Button type="button" size="sm" style={YES} loading={busy} onClick={() => void yes()}>I&apos;m 18 or older</Button>
          <Button type="button" size="sm" variant="ghost" style={PILL} disabled={busy} onClick={later}>Not now</Button>
        </div>
      </Notice>
    </section>
  );
}

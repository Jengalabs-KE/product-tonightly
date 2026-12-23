"use client";
// T31: quick reactions on a Take (Yummy, Helpful, Found it). Anyone signed in can tap one; a tap again
// takes it back. The page is public and cached, so it does not know which ones you gave: the API's
// answer to the first tap says, and the buttons follow it. Not on your own Take (the API says so).
import { useState } from "react";
import { Chip, Text } from "@tonightly/ui-web";
import { API_URL } from "@/src/consumer/lib/config";
import { deviceId, useSession } from "@/src/consumer/session/SessionProvider";
import { QUICK_REACTIONS, tapReaction } from "./takes";

const SESSION_KEY = "tn.session.v1";
function storedToken(): string | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? ((JSON.parse(raw) as { accessToken?: string }).accessToken ?? null) : null;
  } catch {
    return null;
  }
}

export function QuickReactions({ takeId, authorId, counts: initial }: { takeId: string; authorId: string | null; counts: Record<string, number> }) {
  const { state, api } = useSession();
  const [counts, setCounts] = useState(initial);
  const [mine, setMine] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const signedIn = state.status === "signed-in";
  // Your own Take: nothing to react to (the API refuses it too).
  const own = signedIn && !!authorId && state.me.id === authorId;

  const tap = async (kind: string) => {
    if (busy) return;
    if (!signedIn) return setNote("Sign in to react.");
    const before = { counts, mine };
    const next = tapReaction(counts, mine, kind);
    setCounts(next.counts);
    setMine(next.mine);
    setBusy(true);
    setNote(null);
    try {
      await api.call("getMe").catch(() => undefined); // refreshes the token when it is old
      const token = storedToken();
      const device = deviceId();
      const res = await fetch(`${API_URL.replace(/\/$/, "")}/takes/${encodeURIComponent(takeId)}/reactions/${kind}`, {
        method: next.on ? "PUT" : "DELETE",
        headers: { accept: "application/json", ...(device ? { "x-device-id": device } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
        cache: "no-store",
      });
      const json = (await res.json().catch(() => ({}))) as { counts?: Record<string, number>; mine?: string[]; error?: { message?: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "That didn't work. Try again.");
      if (json.counts) setCounts(json.counts);
      if (Array.isArray(json.mine)) setMine(json.mine);
    } catch (e) {
      setCounts(before.counts);
      setMine(before.mine);
      setNote(e instanceof Error ? e.message : "That didn't work. Try again.");
    } finally {
      setBusy(false);
    }
  };

  if (own) return null;
  return (
    <div className="c-stack" style={{ gap: 4, marginTop: 6 }}>
      <div className="c-wrap-row" role="group" aria-label="React to this Take">
        {QUICK_REACTIONS.map((r) => {
          const n = counts[r.kind] ?? 0;
          return (
            <Chip key={r.kind} size="sm" selected={mine.includes(r.kind)} onClick={() => void tap(r.kind)}>
              {n ? `${r.label} ${n}` : r.label}
            </Chip>
          );
        })}
      </div>
      <div role="status">{note ? <Text variant="caption" color="muted" as="p">{note}</Text> : null}</div>
    </div>
  );
}

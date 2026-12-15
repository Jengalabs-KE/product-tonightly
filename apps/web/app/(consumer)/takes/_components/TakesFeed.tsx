"use client";
// pb7 web: the v3 Takes feed (prototype `takes`, `takes-empty`). Friends first, then Near you, then Yours. Vibe chips
// filter the feed in place. Near you needs a Takes-by-area feed the API does not have yet, so it says it opens soon
// rather than showing made-up Takes. Only our own members' Takes show (decision 46). Rules in ../_lib/feed.ts.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Avatar, Stars, Text } from "@tonightly/ui-web";
import { ArtEmptyState, Chip, ChipRow, NavBar, Notice, Segmented } from "@tonightly/ui-web/v2";
import { API_URL } from "@/src/consumer/lib/config";
import { deviceId, useSession } from "@/src/consumer/session/SessionProvider";
import { tokenGetter } from "../../seen/_components/SeenPages";
import { nameOf, targetHref, makeSeenApi } from "../../seen/_lib/seen-api";
import { composeCalls } from "../_lib/compose";
import { byVibe, friendTakes, vibeLabel, vibesIn, type FeedRow, type Seg } from "../_lib/feed";

const SEGS: Array<{ value: Seg; label: string }> = [
  { value: "friends", label: "Friends" },
  { value: "near", label: "Near you" },
  { value: "yours", label: "Yours" },
];

const LEAVE = "/search";

/** The feed, drawn from plain values (tests render it). */
export function TakesFeedView({ seg, rows, vibe, loading, failed, onSeg, onVibe, onLeave, onRetry }: {
  seg: Seg; rows: FeedRow[]; vibe: string | null; loading: boolean; failed: boolean; onSeg: (s: Seg) => void; onVibe: (v: string | null) => void; onLeave?: () => void; onRetry?: () => void;
}) {
  const vibes = vibesIn(rows.map((r) => r.take));
  const shown = byVibe(rows, vibe);
  return (
    <div className="c-wrap c-narrow c-stack" style={{ paddingTop: "1rem", maxWidth: 640 }} data-testid="takes">
      <NavBar title="Takes" right={<Link href={LEAVE} className="tn-t-label" aria-label="Leave a Take" style={{ minHeight: 44, display: "inline-flex", alignItems: "center" }}>Leave a Take</Link>} />
      <Segmented label="Whose Takes" value={seg} options={SEGS} onChange={(v) => onSeg(v)} />
      {vibes.length && seg !== "near" ? (
        <ChipRow label="Vibes">
          {vibes.map((v) => <Chip key={v} size="sm" selected={vibe === v} onPress={() => onVibe(vibe === v ? null : v)}>{vibeLabel(v)}</Chip>)}
        </ChipRow>
      ) : null}
      {seg === "near" ? (
        <Notice tone="info">Takes near you open soon. Friends' Takes and your own are here now.</Notice>
      ) : loading ? (
        <div role="status"><Text variant="body" color="muted" as="p">Loading Takes…</Text></div>
      ) : failed ? (
        <Notice tone="error" action="Try again" onAction={onRetry}>We couldn't load these Takes.</Notice>
      ) : rows.length === 0 ? (
        <ArtEmptyState art="empty-takes" title={seg === "yours" ? "No Takes yet" : "No Takes from friends yet"}
          body="After a night out, a Take takes 20 seconds and helps your crew pick next time." action="Leave a Take" onAction={() => onLeave?.()} />
      ) : (
        <div className="c-stack" style={{ gap: "0.75rem" }}>
          {shown.map(({ take, where }) => {
            const who = take.mine ? "You" : nameOf(take.author);
            return (
              <article key={take.id} className="c-panel-flat" data-testid={`takes-card-${take.id}`}>
                <div style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}>
                  <Avatar name={who} size={36} decorative />
                  <div style={{ flex: 1 }}>
                    <Text variant="body"><strong>{who}</strong>{where ? <>{" at "}<Link href={targetHref(take.target)}><strong>{where}</strong></Link></> : null}</Text>
                    <Stars value={take.overall} />
                    {take.status !== "live" ? <Text variant="caption" color="muted" as="p">{take.status === "removed" ? "Removed" : "Hidden while we check it"}</Text> : null}
                  </div>
                </div>
                {take.text ? <Text variant="body" as="p" style={{ marginTop: "0.5rem" }}>{take.text}</Text> : null}
                {take.tags.length ? <Text variant="caption" color="muted" as="p" style={{ marginTop: "0.375rem" }}>{take.tags.map((t) => `#${vibeLabel(t).toLowerCase()}`).join(" ")}</Text> : null}
                <Link href={`/takes/${take.id}`} aria-label={`Open ${who === "You" ? "your" : `${who}'s`} Take${where ? ` at ${where}` : ""}`} className="tn-t-label" style={{ minHeight: 44, display: "inline-flex", alignItems: "center" }}>Open</Link>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function TakesFeed() {
  const { api } = useSession();
  const router = useRouter();
  const [seg, setSeg] = useState<Seg>("friends");
  const [vibe, setVibe] = useState<string | null>(null);
  const [rows, setRows] = useState<Partial<Record<Seg, FeedRow[] | "failed">>>({ near: [] });
  const getToken = useMemo(() => tokenGetter(api), [api]);
  const seen = useMemo(() => makeSeenApi({ baseUrl: API_URL, deviceId: typeof window === "undefined" ? undefined : deviceId(), getToken }), [getToken]);
  const calls = useMemo(() => composeCalls(API_URL, getToken, deviceId()), [getToken]);
  const have = rows[seg] !== undefined;

  useEffect(() => {
    if (have || seg === "near") return undefined;
    let gone = false;
    const load: Promise<FeedRow[]> = seg === "friends"
      ? seen.feed(0).then((f) => friendTakes(f as Parameters<typeof friendTakes>[0]))
      : calls.myTakes().then((r) => r.takes.map((take) => ({ take })));
    load.then(
      (r) => { if (!gone) setRows((x) => ({ ...x, [seg]: r })); },
      () => { if (!gone) setRows((x) => ({ ...x, [seg]: "failed" })); },
    );
    return () => { gone = true; };
  }, [have, seg, seen, calls]);

  const r = rows[seg];
  return (
    <TakesFeedView seg={seg} vibe={vibe} rows={Array.isArray(r) ? r : []} loading={r === undefined} failed={r === "failed"}
      onSeg={(s) => { setSeg(s); setVibe(null); }} onVibe={setVibe} onLeave={() => router.push(LEAVE)}
      onRetry={() => setRows((x) => { const next = { ...x }; delete next[seg]; return next; })} />
  );
}

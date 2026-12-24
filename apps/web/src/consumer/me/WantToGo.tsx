"use client";
// Me > Want to go: the places, events and things to do a member saved, newest first, each opening its page.
// A save carries only an ID, so names are looked up a page at a time. A name that won't load never hides the save.
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Client, ResponseOf } from "@tonightly/contracts";
import { Button, Notice, Skeleton, Text } from "@tonightly/ui-web";
import { IconTile, ListGroup, ListRow, Text as Text3 } from "@tonightly/ui-web/v2";
import { ButtonLink } from "../components/links";
import { useSession } from "../session/SessionProvider";

type Save = ResponseOf<"listSaves">["saves"][number];
type Info = { name: string; meta: string | null } | "gone" | "failed";

const PAGE = 20;
const AT_ONCE = 5;

const KINDS = {
  place: { path: "/places/", icon: "map-pin", unnamed: "A place you saved" },
  event: { path: "/events/", icon: "ticket", unnamed: "An event you saved" },
  activity: { path: "/activities/", icon: "sparkle", unnamed: "A thing to do you saved" },
} as const;

function refOf(s: Save): { kind: keyof typeof KINDS; id: string } | null {
  if (s.placeId) return { kind: "place", id: s.placeId };
  if (s.eventId) return { kind: "event", id: s.eventId };
  return s.activityId ? { kind: "activity", id: s.activityId } : null;
}

async function lookUp(api: Pick<Client, "call">, s: Save): Promise<Info> {
  try {
    if (s.placeId) {
      const { place } = await api.call("getPlace", { params: { placeId: s.placeId } });
      return { name: place.name, meta: place.subcategory ? place.subcategory.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()) : null };
    }
    if (s.eventId) {
      const { event } = await api.call("getEvent", { params: { eventId: s.eventId } });
      return { name: event.title, meta: event.venueText };
    }
    const { activity } = await api.call("getActivity", { params: { activityId: s.activityId! } });
    return { name: activity.title, meta: activity.placeName ?? activity.areaName };
  } catch (e) {
    const { status, code } = e as { status?: number; code?: string };
    // Only our API's own "not found": a wrong address or a proxy also answers 404.
    return status === 404 && code === "not_found" ? "gone" : "failed";
  }
}

export function WantToGo() {
  const { state, api } = useSession();
  const router = useRouter();
  const member = state.status === "signed-in" && state.me.kind === "member";
  const [saves, setSaves] = useState<Save[] | "failed" | null>(null);
  const [names, setNames] = useState<Record<string, Info>>({});
  const [shown, setShown] = useState(PAGE);
  const alive = useRef(true);

  /** Names for these saves, a few at a time. */
  const name = useCallback(async (list: Save[]) => {
    for (let i = 0; i < list.length && alive.current; i += AT_ONCE) {
      const some = await Promise.all(list.slice(i, i + AT_ONCE).map(async (s) => [s.id, await lookUp(api, s)] as const));
      if (alive.current) setNames((n) => ({ ...n, ...Object.fromEntries(some) }));
    }
  }, [api]);
  const load = useCallback(() => {
    api.call("listSaves", { query: { things: "1" } }).then((r) => {
      if (!alive.current) return;
      const known = r.saves.filter(refOf);
      setSaves(known);
      void name(known.slice(0, PAGE));
    }, () => { if (alive.current) setSaves("failed"); });
  }, [api, name]);
  useEffect(() => {
    alive.current = true;
    if (member) load();
    return () => { alive.current = false; };
  }, [member, load]);

  const list = Array.isArray(saves) ? saves : [];
  const page = list.slice(0, shown);
  const unnamed = page.filter((s) => names[s.id] === "failed");
  const more = () => {
    void name(list.slice(shown, shown + PAGE));
    setShown(shown + PAGE);
  };
  const again = () => {
    setNames((n) => Object.fromEntries(Object.entries(n).filter(([, v]) => v !== "failed")));
    void name(unnamed);
  };

  return (
    <div className="c-wrap c-narrow c-stack" style={{ paddingTop: "1.5rem", maxWidth: 640 }}>
      <Link href="/me" className="tn-t-label" style={{ minHeight: 44, display: "inline-flex", alignItems: "center" }}>Back to Me</Link>
      <Text3 variant="large-title" as="h1">Want to go</Text3>
      {!member ? <Text variant="body" color="text-2" as="p">You joined from a plan link. Saving places needs a full account.</Text>
        : saves === null ? <div role="progressbar" aria-label="Loading your saves" aria-busy="true"><Skeleton width="100%" height={120} /></div>
          : saves === "failed" ? (
            <>
              <Notice tone="error">We couldn&apos;t load what you saved. Nothing is lost.</Notice>
              <div><Button variant="secondary" size="sm" onClick={() => { setSaves(null); load(); }}>Try again</Button></div>
            </>
          ) : saves.length === 0 ? (
            <>
              <Text variant="body" color="text-2" as="p">Nothing saved yet. Tap Save on a place, event or thing to do and it shows here.</Text>
              <div><ButtonLink href="/explore" variant="secondary">Explore</ButtonLink></div>
            </>
          ) : (
            <>
              <ListGroup lead>
                {page.map((s) => {
                  const ref = refOf(s)!;
                  const kind = KINDS[ref.kind];
                  const info = names[s.id];
                  const lead = <IconTile icon={kind.icon} />;
                  if (info === "gone") return <ListRow key={s.id} title={kind.unnamed} subtitle="No longer listed" lead={lead} />;
                  const known = typeof info === "object" ? info : null;
                  return <ListRow key={s.id} title={known?.name ?? kind.unnamed} subtitle={known ? known.meta ?? undefined : info ? "The name didn't load. Tap to open it." : "Loading the name…"} lead={lead} accessory="chevron" onClick={() => router.push(`${kind.path}${ref.id}`)} />;
                })}
              </ListGroup>
              {unnamed.length ? <div><Button variant="secondary" size="sm" onClick={again}>Load the names again</Button></div> : null}
              {list.length > shown ? <div><Button variant="secondary" size="sm" onClick={more}>Show more</Button></div> : null}
            </>
          )}
    </div>
  );
}

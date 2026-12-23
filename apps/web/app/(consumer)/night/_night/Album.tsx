"use client";
// pt41: the shared album on the members' night page of a plan that has happened. Members see
// everyone's photos (guests' too), add their own with the consent tick, and remove their own; the
// organiser can remove any. Photos are re-drawn and stripped of location data before they leave.
import type { AlbumView, Client } from "@tonightly/contracts";
import { Button, Notice, Text } from "@tonightly/ui-web";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlbumFlowError, ALBUM_TYPES, addAlbumPhoto, type AlbumSteps, type FlowOptions } from "@/app/(guest)/_lib/guest/album-flow";
import { plainError } from "./load";

/** The album routes through the shared typed client. No React, so tests can use a fake client. */
export function memberAlbum(api: Client, planId: string) {
  const params = { planId };
  const steps: AlbumSteps<AlbumView> = {
    start: (body) => api.call("startAlbumPhoto", { params, body }),
    done: (photoId) => api.call("finishAlbumPhoto", { params: { planId, photoId } }),
  };
  return {
    list: () => api.call("getAlbum", { params }),
    remove: (photoId: string) => api.call("removeAlbumPhoto", { params: { planId, photoId } }),
    report: (photoId: string, note?: string) => api.call("reportAlbumPhoto", { params: { planId, photoId }, body: note ? { note } : {} }),
    add: (file: Blob, consent: boolean, opts: FlowOptions = {}) => addAlbumPhoto(file, consent, steps, opts),
  };
}

const who = (p: AlbumView["photos"][number]) => (p.mine ? "you" : p.addedBy.firstName ?? (p.addedBy.kind === "guest" ? "a guest" : "someone"));

export interface MemberAlbumViewProps {
  album: AlbumView | null;
  loading: boolean;
  error: string | null;
  busy: string | null;
  consent: boolean;
  onConsent: (v: boolean) => void;
  onPick: (file: File) => void;
  onRemove: (photoId: string) => void;
  /** "Report this photo": files it for a person to look at within 24 hours. */
  onReport?: (photoId: string) => void;
  /** Photos reported in this visit. */
  reported?: readonly string[];
}

/** What the album looks like. Pure. */
export function MemberAlbumView(p: MemberAlbumViewProps) {
  const a = p.album;
  const file = useRef<HTMLInputElement>(null);
  return (
    <div className="c-stack" data-testid="album" style={{ gap: "0.625rem" }}>
      <Text variant="title-3" as="h3">The album</Text>
      {p.loading && !a ? <Text variant="body" color="text-2" as="p">Loading the photos…</Text> : null}
      {a && !a.switchedOn ? <div data-testid="album-off"><Notice tone="plain">Photos are not switched on here yet.</Notice></div> : null}
      {a && a.switchedOn ? (
        <>
          {a.photos.length === 0 ? <div data-testid="album-empty"><Text variant="body" color="text-2" as="p">No photos yet. Add the first one from the night.</Text></div> : (
            <ul data-testid="album-photos" style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: 8 }}>
              {a.photos.map((ph) => (
                <li key={ph.photoId} data-testid={`album-photo-${ph.photoId}`}>
                  {ph.url ? (
                    <img src={ph.url} alt={`Photo added by ${who(ph)}`} loading="lazy" style={{ width: "100%", aspectRatio: "1", objectFit: "cover", borderRadius: 12 }} />
                  ) : <Text variant="caption" color="muted" as="p">Photo not available just now</Text>}
                  <Text variant="caption" color="muted" as="p">Added by {who(ph)}</Text>
                  {ph.canRemove ? (
                    <Button variant="ghost" size="xs" disabled={p.busy !== null} loading={p.busy === `remove:${ph.photoId}`} onClick={() => p.onRemove(ph.photoId)} data-testid={`album-remove-${ph.photoId}`}>Remove</Button>
                  ) : null}
                  {p.onReport && !ph.mine ? (
                    p.reported?.includes(ph.photoId) ? (
                      <div data-testid={`album-reported-${ph.photoId}`}><Text variant="caption" color="muted" as="p">Thanks. A person will look at it within 24 hours.</Text></div>
                    ) : (
                      <Button variant="ghost" size="xs" disabled={p.busy !== null} loading={p.busy === `report:${ph.photoId}`} onClick={() => p.onReport?.(ph.photoId)} data-testid={`album-report-${ph.photoId}`}>Report this photo</Button>
                    )
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          {a.canAdd ? (
            <div className="c-stack" data-testid="album-add" style={{ gap: "0.5rem" }}>
              <label className="nt-tick" style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                <input type="checkbox" checked={p.consent} onChange={(e) => p.onConsent(e.currentTarget.checked)} data-testid="album-consent" />
                <Text variant="body" as="span">The people in this photo are happy for it to be shared.</Text>
              </label>
              <Button variant="secondary" size="sm" icon="plus"disabled={!p.consent || p.busy !== null} loading={p.busy === "add"} onClick={() => file.current?.click()} data-testid="album-add-button">Add a photo</Button>
              <input ref={file} type="file" accept={ALBUM_TYPES.join(",")} disabled={!p.consent || p.busy !== null} data-testid="album-file" hidden
                onChange={(e) => {
                  const f = e.currentTarget.files?.[0];
                  e.currentTarget.value = "";
                  if (f) p.onPick(f);
                }} />
              <Text variant="caption" color="muted" as="p">Location and camera details are taken out of every photo. Guests on the plan see the album too.</Text>
            </div>
          ) : <div data-testid="album-full"><Text variant="caption" color="muted" as="p">You&apos;ve added all the photos you can to this album for now.</Text></div>}
        </>
      ) : null}
      {p.error ? <div role="alert"><Notice tone="warning">{p.error}</Notice></div> : null}
    </div>
  );
}

const words = (e: unknown): string => (e instanceof AlbumFlowError ? e.message : plainError(e));

/** The album for a member: loads it, adds and removes. */
export function MemberAlbum({ api, planId }: { api: Client; planId: string }) {
  const [album, setAlbum] = useState<AlbumView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [reported, setReported] = useState<string[]>([]);
  const busyRef = useRef<string | null>(null);
  const routes = useMemo(() => memberAlbum(api, planId), [api, planId]);

  useEffect(() => {
    let live = true;
    routes.list().then(
      (a) => live && (setAlbum(a), setLoading(false)),
      (e) => live && (setError(words(e)), setLoading(false)),
    );
    return () => { live = false; };
  }, [routes]);

  const run = useCallback(async (key: string, fn: () => Promise<AlbumView>) => {
    if (busyRef.current) return;
    busyRef.current = key;
    setBusy(key);
    setError(null);
    try {
      setAlbum(await fn());
      if (key === "add") setConsent(false);
    } catch (e) {
      setError(words(e));
    } finally {
      busyRef.current = null;
      setBusy(null);
    }
  }, []);

  return (
    <MemberAlbumView
      album={album}
      loading={loading}
      error={error}
      busy={busy}
      consent={consent}
      onConsent={setConsent}
      onPick={(f) => void run("add", () => routes.add(f, consent, { maxBytes: album?.limits.maxBytes }))}
      onRemove={(id) => void run(`remove:${id}`, () => routes.remove(id))}
      reported={reported}
      onReport={(id) => void run(`report:${id}`, async () => {
        await routes.report(id);
        setReported((x) => [...x, id]);
        return album!;
      })}
    />
  );
}

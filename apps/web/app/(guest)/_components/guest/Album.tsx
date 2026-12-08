"use client";

/**
 * pt41: the shared album on the guest page of a plan that has happened, and "Plan your own night".
 * A joined guest sees everyone's photos and can add their own (with the consent tick) and remove
 * their own. The photo is re-drawn and stripped of location data before it leaves the browser.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { GuestAlbum } from "../../_lib/guest/album";
import { guestAlbumClient } from "../../_lib/guest/album-client";
import { AlbumFlowError, ALBUM_TYPES } from "../../_lib/guest/album-flow";
import { GuestCallError } from "../../_lib/guest/client";

/** Where "Plan your own night" goes: the web's start-a-plan page, which asks for sign-in first. */
export const PLAN_YOUR_OWN_HREF = "/plans/new";

export function PlanYourOwn() {
  return (
    <aside className="pg-panel" data-testid="plan-your-own" style={{ marginTop: 24 }}>
      <h2 className="pg-h2">Plan your own night</h2>
      <p className="pg-sub">Pick a few places, share one link, and let your friends vote. No app needed to join.</p>
      <a className="pg-btn pg-btn--tinted pg-btn--full" href={PLAN_YOUR_OWN_HREF} data-testid="plan-your-own-link">Plan your own night</a>
    </aside>
  );
}

const who = (p: GuestAlbum["photos"][number]) => (p.mine ? "you" : p.addedBy.firstName ?? (p.addedBy.kind === "guest" ? "a guest" : "someone"));

export interface AlbumPanelProps {
  album: GuestAlbum | null;
  loading: boolean;
  error: string | null;
  busy: string | null;
  consent: boolean;
  onConsent: (v: boolean) => void;
  onPick: (file: File) => void;
  onRemove: (photoId: string) => void;
  /** "Report this photo": files it for a person to look at within 24 hours. */
  onReport?: (photoId: string) => void;
  /** Photos reported in this visit, so the button turns into a thank-you. */
  reported?: readonly string[];
}

/** What the album looks like. Pure: draws what it is given. */
export function AlbumPanel(p: AlbumPanelProps) {
  const a = p.album;
  return (
    <section className="pg-section" data-testid="album" aria-labelledby="album-h" style={{ marginTop: 24 }}>
      <h2 className="pg-h2" id="album-h">The album</h2>
      {p.loading && !a ? <p className="pg-sub" role="status">Loading the photos…</p> : null}
      {a && !a.switchedOn ? (
        <p className="pg-note" data-testid="album-off" role="status">Photos are not switched on here yet.</p>
      ) : null}
      {a && a.switchedOn ? (
        <>
          <p className="pg-sub">Photos from the night, from everyone who was there.</p>
          {a.photos.length === 0 ? <p className="pg-fn" data-testid="album-empty">No photos yet. Be the first.</p> : (
            <ul data-testid="album-photos" style={{ listStyle: "none", padding: 0, margin: "12px 0", display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: 8 }}>
              {a.photos.map((ph) => (
                <li key={ph.photoId} data-testid={`album-photo-${ph.photoId}`} style={{ position: "relative" }}>
                  {ph.url ? (
                    <img src={ph.url} alt={`Photo added by ${who(ph)}`} loading="lazy" style={{ width: "100%", aspectRatio: "1", objectFit: "cover", borderRadius: 12 }} />
                  ) : (
                    <div className="pg-fn" style={{ aspectRatio: "1", display: "grid", placeItems: "center" }}>Photo not available just now</div>
                  )}
                  <p className="pg-fn" style={{ margin: "4px 0 0" }}>Added by {who(ph)}</p>
                  {ph.canRemove ? (
                    <button type="button" className="pg-btn pg-btn--plain" disabled={p.busy !== null} onClick={() => p.onRemove(ph.photoId)} data-testid={`album-remove-${ph.photoId}`}>
                      {p.busy === `remove:${ph.photoId}` ? "Removing…" : "Remove"}
                    </button>
                  ) : null}
                  {p.onReport && !ph.mine ? (
                    p.reported?.includes(ph.photoId) ? (
                      <p className="pg-fn" role="status" data-testid={`album-reported-${ph.photoId}`}>Thanks. A person will look at it within 24 hours.</p>
                    ) : (
                      <button type="button" className="pg-btn pg-btn--plain" disabled={p.busy !== null} onClick={() => p.onReport?.(ph.photoId)} data-testid={`album-report-${ph.photoId}`}>
                        {p.busy === `report:${ph.photoId}` ? "Sending…" : "Report this photo"}
                      </button>
                    )
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          {a.canAdd ? (
            <div data-testid="album-add">
              <label className="pg-fn" style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                <input type="checkbox" checked={p.consent} onChange={(e) => p.onConsent(e.currentTarget.checked)} data-testid="album-consent" />
                <span>The people in this photo are happy for it to be shared.</span>
              </label>
              <label className={`pg-btn pg-btn--tinted pg-btn--full${!p.consent || p.busy !== null ? " is-disabled" : ""}`} aria-disabled={!p.consent || p.busy !== null} style={{ marginTop: 8 }}>
                {p.busy === "add" ? "Adding…" : "Add a photo"}
                <input
                  type="file"
                  accept={ALBUM_TYPES.join(",")}
                  disabled={!p.consent || p.busy !== null}
                  data-testid="album-file"
                  style={{ display: "none" }}
                  onChange={(e) => {
                    const f = e.currentTarget.files?.[0];
                    e.currentTarget.value = "";
                    if (f) p.onPick(f);
                  }}
                />
              </label>
              <p className="pg-fn" style={{ marginTop: 6 }}>Location and camera details are taken out of every photo. You or the organiser can remove it later.</p>
            </div>
          ) : (
            <p className="pg-fn" data-testid="album-full">This album has taken all the photos it can from you for now.</p>
          )}
        </>
      ) : null}
      {p.error ? <p className="pg-error" role="alert">{p.error}</p> : null}
    </section>
  );
}

const words = (e: unknown): string =>
  e instanceof AlbumFlowError || e instanceof GuestCallError ? e.message : "That didn't work on our side. Try again in a moment.";

/** The album for a joined guest: loads it, adds and removes. */
export function GuestAlbumSection({ code }: { code: string }) {
  const [album, setAlbum] = useState<GuestAlbum | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [reported, setReported] = useState<string[]>([]);
  const busyRef = useRef<string | null>(null);

  useEffect(() => {
    let live = true;
    guestAlbumClient.list(code).then(
      (a) => live && (setAlbum(a), setLoading(false)),
      (e) => live && (setError(words(e)), setLoading(false)),
    );
    return () => { live = false; };
  }, [code]);

  const run = useCallback(async (key: string, fn: () => Promise<GuestAlbum>) => {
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
    <AlbumPanel
      album={album}
      loading={loading}
      error={error}
      busy={busy}
      consent={consent}
      onConsent={setConsent}
      onPick={(f) => void run("add", () => guestAlbumClient.add(code, f, consent, { maxBytes: album?.limits.maxBytes }))}
      onRemove={(id) => void run(`remove:${id}`, () => guestAlbumClient.remove(code, id))}
      reported={reported}
      onReport={(id) => void run(`report:${id}`, async () => {
        await guestAlbumClient.report(code, id);
        setReported((x) => [...x, id]);
        return album!;
      })}
    />
  );
}

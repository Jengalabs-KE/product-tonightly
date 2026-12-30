/**
 * pt41: the shared album on the night screen of a plan that has happened (plan/17 T41). Members see
 * everyone's photos, guests' too; they add their own with the consent tick, remove their own, and the
 * organiser can remove any. Built with the v2 kit already on this screen; no new design.
 */
import type { AlbumView } from "@tonightly/contracts";
import { ApiCallError } from "@tonightly/contracts";
import { Card, Icon, Notice, Text, useTheme } from "@tonightly/ui-native";
import { Button } from "../../plan/ui/Button";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { useShell } from "@/src/shell/Shell";
import { Photo, Pressable } from "@/src/ui";
import { AlbumError, liveAlbum, type AlbumPort } from "../data/album";
import { AlbumSkeleton } from "./skeletons";

function words(e: unknown): string {
  if (e instanceof AlbumError) return e.message;
  if (e instanceof ApiCallError) {
    if (e.code === "network") return "We can't reach Plansy right now. Check your connection and try again.";
    if (e.status >= 500 && e.code !== "unavailable") return "That didn't work on our side. Try again in a moment.";
    return e.message;
  }
  return "That didn't work on our side. Try again in a moment.";
}

const who = (p: AlbumView["photos"][number]) => (p.mine ? "you" : p.addedBy.firstName ?? (p.addedBy.kind === "guest" ? "a guest" : "someone"));

/** A read link lasts an hour (contracts, `AlbumPhoto.url`). After this long, take the new one. */
const KEEP_LINK_MS = 50 * 60_000;

/**
 * The server signs new links on every answer, and a new link loads its photo again from nothing. So a
 * photo already on screen keeps the link it has until that link is close to its end.
 */
function keepLinks(next: AlbumView, links: Map<string, { url: string; at: number }>): AlbumView {
  const now = Date.now();
  return {
    ...next,
    photos: next.photos.map((p) => {
      const had = links.get(p.photoId);
      if (had && now - had.at < KEEP_LINK_MS) return { ...p, url: had.url };
      if (p.url) links.set(p.photoId, { url: p.url, at: now });
      return p;
    }),
  };
}

/** The album through the app's own client and the phone's tools. */
export function LiveNightAlbum({ planId }: { planId: string }) {
  const { api } = useShell();
  const port = useMemo(() => liveAlbum(api), [api]);
  return <NightAlbum planId={planId} port={port} />;
}

export function NightAlbum({ planId, port }: { planId: string; port: AlbumPort }) {
  const c = useTheme().colors;
  const [album, setAlbum] = useState<AlbumView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [reported, setReported] = useState<string[]>([]);
  const busyRef = useRef<string | null>(null);
  const links = useRef(new Map<string, { url: string; at: number }>());

  useEffect(() => {
    let live = true;
    port.list(planId).then(
      (a) => live && (setAlbum(keepLinks(a, links.current)), setLoading(false)),
      (e) => live && (setError(words(e)), setLoading(false)),
    );
    return () => { live = false; };
  }, [port, planId]);

  const run = useCallback(async (key: string, fn: () => Promise<AlbumView | null>) => {
    if (busyRef.current) return;
    busyRef.current = key;
    setBusy(key);
    setError(null);
    try {
      const next = await fn();
      if (next) {
        setAlbum(keepLinks(next, links.current));
        if (key === "add") setConsent(false);
      }
    } catch (e) {
      setError(words(e));
    } finally {
      busyRef.current = null;
      setBusy(null);
    }
  }, []);

  const a = album;
  return (
    <Card style={{ padding: 16, marginTop: 10 }}>
      <View testID="album" style={{ gap: 10 }}>
        <Text variant="title-3" heading>The album</Text>
        {loading && !a ? <AlbumSkeleton /> : null}
        {a && !a.switchedOn ? <View testID="album-off"><Notice tone="plain">Photos are not switched on here yet.</Notice></View> : null}
        {a && a.switchedOn ? (
          <>
            {a.photos.length === 0 ? (
              <View testID="album-empty"><Text variant="body" color="text-2">No photos yet. Add the first one from the night.</Text></View>
            ) : (
              <View testID="album-photos" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {a.photos.map((ph) => (
                  <View key={ph.photoId} testID={`album-photo-${ph.photoId}`} style={{ width: "48%" }}>
                    {ph.url ? (
                      <Photo uri={ph.url} height={0} radius={12} alt={`Photo added by ${who(ph)}`} style={{ height: "auto", aspectRatio: 1 }} />
                    ) : (
                      <View style={{ aspectRatio: 1, borderRadius: 12, backgroundColor: c["surface-2"], alignItems: "center", justifyContent: "center" }}>
                        <Text variant="caption" color="muted">Photo not available just now</Text>
                      </View>
                    )}
                    <Text variant="caption" color="muted">{`Added by ${who(ph)}`}</Text>
                    {ph.canRemove ? (
                      <Button variant="ghost" size="sm" icon="x" disabled={busy !== null} loading={busy === `remove:${ph.photoId}`}
                        onPress={() => void run(`remove:${ph.photoId}`, () => port.remove(planId, ph.photoId))} testID={`album-remove-${ph.photoId}`} label="Remove this photo">Remove</Button>
                    ) : null}
                    {!ph.mine ? (
                      reported.includes(ph.photoId) ? (
                        <View testID={`album-reported-${ph.photoId}`}><Text variant="caption" color="muted">Thanks. A person will look at it within 24 hours.</Text></View>
                      ) : (
                        <Button variant="ghost" size="sm" disabled={busy !== null} loading={busy === `report:${ph.photoId}`}
                          onPress={() => void run(`report:${ph.photoId}`, async () => { await port.report(planId, ph.photoId); setReported((x) => [...x, ph.photoId]); return a; })}
                          testID={`album-report-${ph.photoId}`} label="Report this photo">Report this photo</Button>
                      )
                    ) : null}
                  </View>
                ))}
              </View>
            )}
            {a.canAdd ? (
              <View testID="album-add" style={{ gap: 8 }}>
                <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: consent }} feedback="dim" haptic="selection" onPress={() => setConsent((v) => !v)} testID="album-consent"
                  style={{ flexDirection: "row", gap: 8, alignItems: "flex-start", minHeight: 44 }}>
                  <Icon name="check-circle" weight={consent ? "fill" : "regular"} color={consent ? c.primary : c["text-muted"]} />
                  <View style={{ flex: 1 }}><Text variant="body">The people in this photo are happy for it to be shared.</Text></View>
                </Pressable>
                <Button variant="secondary" icon="plus" full disabled={!consent || busy !== null} loading={busy === "add"}
                  onPress={() => void run("add", () => port.add(planId, consent, a.limits.maxBytes))} testID="album-add-button">Add a photo</Button>
                <Text variant="caption" color="muted">Location and camera details are taken out of every photo. Guests on the plan see the album too.</Text>
              </View>
            ) : (
              <View testID="album-full"><Text variant="caption" color="muted">You've added all the photos you can to this album for now.</Text></View>
            )}
          </>
        ) : null}
        {error ? <View testID="album-error"><Notice tone="warning">{error}</Notice></View> : null}
      </View>
    </Card>
  );
}

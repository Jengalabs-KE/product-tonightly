"use client";
/** Your photos: upload (one-time links), see, remove. Photos from others are removed by request (Help). */
import { useState } from "react";
import { Badge, Button, Icon, Text } from "@tonightly/ui-web";
import { errorText } from "../../_lib/errors";
import { useVenueSession } from "../../_lib/session";
import type { Listing } from "../../_lib/types";
import { PHOTO_TYPES, fileProblem, putFile } from "../../_lib/upload";
import { useVenueArea } from "../VenueArea";
import { Section, Status } from "../ui";

const MAX = 30;

export function PhotosCard({ listing, canEdit }: { listing: Listing; canEdit: boolean }) {
  const { venue } = useVenueSession();
  const { placeId, setListing } = useVenueArea();
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<{ kind: "idle" } | { kind: "saved"; text: string } | { kind: "error"; text: string }>({ kind: "idle" });
  const photos = listing.photos;

  async function add(files: File[]) {
    const bad = files.map((f) => fileProblem(f, PHOTO_TYPES, 8)).find(Boolean);
    if (bad) return setState({ kind: "error", text: bad });
    if (photos.length + files.length > MAX) return setState({ kind: "error", text: `A venue can have ${MAX} photos. Remove some first.` });
    setBusy(true);
    setState({ kind: "idle" });
    try {
      const paths: string[] = [];
      for (const f of files) {
        const up = await venue("startVenueUpload", { params: { placeId }, body: { purpose: "photo", contentType: f.type, bytes: f.size } });
        paths.push(await putFile(up, f));
      }
      const r = await venue("addVenuePhotos", { params: { placeId }, body: { paths } });
      setListing((l) => ({ ...l, photos: r.photos, lastVerified: new Date().toISOString() }));
      setState({ kind: "saved", text: `${files.length === 1 ? "Photo" : `${files.length} photos`} added. Live on your page now.` });
    } catch (e) {
      setState({ kind: "error", text: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  async function remove(photoId: string) {
    setBusy(true);
    try {
      const r = await venue("deleteVenuePhoto", { params: { placeId, photoId } });
      setListing((l) => ({ ...l, photos: r.photos }));
      setState({ kind: "saved", text: "Photo removed." });
    } catch (e) {
      setState({ kind: "error", text: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section id="photos" title="Photos" aside={<Text variant="caption" color="muted">{photos.length} of {MAX}</Text>}
      intro="Your own photos of the space, the food and the drinks. JPG, PNG or WebP, up to 8 MB each.">
      {photos.length ? (
        <ul className="v-photos">
          {photos.map((p, n) => (
            <li key={p.id} className="v-photo">
              <img src={p.url} alt={`Photo ${n + 1} of ${photos.length}`} loading="lazy" />
              <div className="v-photo-foot">
                {p.origin === "venue" ? <Badge tone="dusk" icon="seal-check" iconWeight="fill">Yours</Badge> : <Badge tone="promo">{p.credit ?? "From a guest"}</Badge>}
                {p.origin === "venue" && canEdit ? <Button variant="ghost" size="xs" disabled={busy} onClick={() => void remove(p.id)} aria-label={`Remove photo ${n + 1}`}>Remove</Button> : null}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="v-empty"><Icon name="storefront" size={28} /><Text variant="body" color="text-2" as="p">No photos yet. Listings with photos get picked more in group votes.</Text></div>
      )}
      {canEdit ? (
        <label className={`v-file${busy ? " v-file-busy" : ""}`}>
          <input type="file" accept={PHOTO_TYPES.join(",")} multiple disabled={busy} onChange={(e) => {
            const files = [...(e.target.files ?? [])].slice(0, 10);
            e.target.value = "";
            if (files.length) void add(files);
          }} />
          {busy ? <span className="tn-spinner tn-spinner-primary" aria-hidden /> : <Icon name="plus" />}
          <span className="tn-t-label">{busy ? "Uploading…" : "Add photos"}</span>
        </label>
      ) : null}
      <Status state={state} />
    </Section>
  );
}

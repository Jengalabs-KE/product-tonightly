"use client";
import { useCallback, useState } from "react";
import { errorCode, errorText } from "../../_lib/errors";
import { useVenueSession } from "../../_lib/session";
import type { ListingFieldName, UpdateListingBody } from "../../_lib/types";
import { useVenueArea } from "../VenueArea";

export type SaveState = { kind: "idle" } | { kind: "saved"; text: string } | { kind: "error"; text: string };
export const SAVED = "Saved. It's live on your page now.";
/** When the public page could not be refreshed: its cache lasts 10 minutes. */
export const SAVED_LATER = "Saved. It can take up to 10 minutes to show on your public page.";

/** Saves one section of the listing. Every save publishes at once and resets the freshness date. */
export function useSave() {
  const { venue, refreshPublicPage } = useVenueSession();
  const { placeId, setListing } = useVenueArea();
  const [state, setState] = useState<SaveState>({ kind: "idle" });
  const [busy, setBusy] = useState(false);

  const save = useCallback(
    async (body: UpdateListingBody): Promise<boolean> => {
      setBusy(true);
      setState({ kind: "idle" });
      try {
        const { listing } = await venue("updateVenueListing", { params: { placeId }, body });
        setListing(listing);
        setState({ kind: "saved", text: (await refreshPublicPage(placeId)) ? SAVED : SAVED_LATER });
        return true;
      } catch (e) {
        setState({ kind: "error", text: errorText(e) });
        return false;
      } finally {
        setBusy(false);
      }
    },
    [venue, refreshPublicPage, placeId, setListing],
  );

  const confirm = useCallback(
    async (fields: ListingFieldName[], website?: string): Promise<boolean> => {
      setBusy(true);
      setState({ kind: "idle" });
      try {
        const { listing } = await venue("confirmVenueListing", { params: { placeId }, body: website === undefined ? { fields } : { fields, website } });
        setListing(listing);
        const fresh = await refreshPublicPage(placeId);
        setState({ kind: "saved", text: fresh ? "Thanks. Marked as checked today." : "Thanks. Marked as checked today. It can take up to 10 minutes to show on your public page." });
        return true;
      } catch (e) {
        // The address changed while the card was open: show the new one, so it can be checked.
        if (website !== undefined && errorCode(e) === "conflict") await venue("getVenueListing", { params: { placeId } }).then((r) => setListing(r.listing), () => undefined);
        setState({ kind: "error", text: errorText(e) });
        return false;
      } finally {
        setBusy(false);
      }
    },
    [venue, refreshPublicPage, placeId, setListing],
  );

  return { save, confirm, state, busy, setState };
}

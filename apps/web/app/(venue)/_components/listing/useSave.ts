"use client";
import { useCallback, useState } from "react";
import { errorText } from "../../_lib/errors";
import { useVenueSession } from "../../_lib/session";
import type { ListingFieldName, UpdateListingBody } from "../../_lib/types";
import { useVenueArea } from "../VenueArea";

export type SaveState = { kind: "idle" } | { kind: "saved"; text: string } | { kind: "error"; text: string };
export const SAVED = "Saved. It's live on your page now.";

/** Saves one section of the listing. Every save publishes at once and resets the freshness date. */
export function useSave() {
  const { venue } = useVenueSession();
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
        setState({ kind: "saved", text: SAVED });
        return true;
      } catch (e) {
        setState({ kind: "error", text: errorText(e) });
        return false;
      } finally {
        setBusy(false);
      }
    },
    [venue, placeId, setListing],
  );

  const confirm = useCallback(
    async (fields: ListingFieldName[]): Promise<boolean> => {
      setBusy(true);
      setState({ kind: "idle" });
      try {
        const { listing } = await venue("confirmVenueListing", { params: { placeId }, body: { fields } });
        setListing(listing);
        setState({ kind: "saved", text: "Thanks. Marked as checked today." });
        return true;
      } catch (e) {
        setState({ kind: "error", text: errorText(e) });
        return false;
      } finally {
        setBusy(false);
      }
    },
    [venue, placeId, setListing],
  );

  return { save, confirm, state, busy, setState };
}

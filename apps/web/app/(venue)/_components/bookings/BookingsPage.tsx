"use client";
/** V6: bookings Tonightly sent you, read-only. At MVP staff answer on WhatsApp as they do today. */
import { useCallback, useEffect, useState } from "react";
import { Badge, Button, Notice, SegmentedControl, Text } from "@tonightly/ui-web";
import { errorText, isNotOpen } from "../../_lib/errors";
import { ago, slotText } from "../../_lib/format";
import { ROUTE_LABEL, bookingNeedsYou, bookingStatus } from "../../_lib/labels";
import { useVenueSession } from "../../_lib/session";
import type { BookingWhen, VenueBooking } from "../../_lib/types";
import { useVenueArea } from "../VenueArea";
import { Loading, OpensSoon, Section } from "../ui";

type Load = { kind: "loading" } | { kind: "closed" } | { kind: "error"; text: string } | { kind: "ok"; list: VenueBooking[]; next: string | null };

export function BookingsPage() {
  const { venue } = useVenueSession();
  const { placeId } = useVenueArea();
  const [when, setWhen] = useState<BookingWhen>("upcoming");
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [more, setMore] = useState(false);

  const fetchPage = useCallback(async (w: BookingWhen, before?: string) => {
    const r = await venue("listVenueBookings", { params: { placeId }, query: { when: w, ...(before ? { before } : {}) } });
    return r;
  }, [venue, placeId]);

  useEffect(() => {
    let live = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoad({ kind: "loading" });
    fetchPage(when)
      .then((r) => live && setLoad({ kind: "ok", list: r.bookings, next: r.nextBefore }))
      .catch((e) => live && setLoad(isNotOpen(e) ? { kind: "closed" } : { kind: "error", text: errorText(e) }));
    // New requests arrive while the host stand has this open: look again every minute.
    const t = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      fetchPage(when).then((r) => live && setLoad((s) => (s.kind === "ok" ? { ...s, list: r.bookings, next: r.nextBefore } : s))).catch(() => undefined);
    }, 60_000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [when, fetchPage]);

  async function loadMore() {
    if (load.kind !== "ok" || !load.next) return;
    setMore(true);
    try {
      const r = await fetchPage(when, load.next);
      setLoad({ kind: "ok", list: [...load.list, ...r.bookings], next: r.nextBefore });
    } catch (e) {
      setLoad({ kind: "error", text: errorText(e) });
    } finally {
      setMore(false);
    }
  }

  const waiting = load.kind === "ok" ? load.list.filter(bookingNeedsYou).length : 0;
  return (
    <div className="v-stack">
      <Section title="Bookings from Tonightly" aside={<div className="v-seg"><SegmentedControl label="Which bookings" value={when} onChange={(v) => setWhen(v as BookingWhen)} options={[{ value: "upcoming", label: "Upcoming" }, { value: "past", label: "Past" }]} /></div>}
        intro="What Tonightly's booking assistant sent you, so the team can see it in one place. Reply to requests on WhatsApp, as you do now.">
        {load.kind === "loading" ? <Loading label="Loading bookings" /> : null}
        {load.kind === "closed" ? <OpensSoon what="The bookings list" /> : null}
        {load.kind === "error" ? <Notice tone="error">{load.text}</Notice> : null}
        {load.kind === "ok" ? (
          load.list.length === 0 ? (
            <Text variant="body" color="text-2" as="p">{when === "upcoming" ? "Nothing booked through Tonightly yet. Turn on booking requests on your Listing tab so groups can book you." : "No past bookings yet."}</Text>
          ) : (
            <>
              {when === "upcoming" && waiting ? <Notice tone="warning">{waiting === 1 ? "1 request is" : `${waiting} requests are`} waiting for your reply on WhatsApp.</Notice> : null}
              <div className="v-table" role="table" aria-label={`${when === "upcoming" ? "Upcoming" : "Past"} bookings`}>
                <div className="v-tr v-th" role="row">
                  <span role="columnheader">When</span><span role="columnheader">Name</span><span role="columnheader">Party</span><span role="columnheader">How</span><span role="columnheader">Status</span>
                </div>
                {load.list.map((b) => {
                  const s = bookingStatus(b.state);
                  return (
                    <div key={b.id} className={`v-tr${bookingNeedsYou(b) ? " v-tr-hot" : ""}`} role="row">
                      <span role="cell" className="v-td-when"><Text variant="label" as="span">{slotText(b.slot)}</Text><Text variant="caption" color="muted" as="span" className="v-block">{b.code} · asked {ago(b.requestedAt)}</Text></span>
                      <span role="cell" className="v-td-name">{b.tableName ?? "Guest"}</span>
                      <span role="cell" className="v-td-party">{b.partySize}<span className="v-td-unit"> people</span></span>
                      <span role="cell" className="v-td-how tn-c-muted">{ROUTE_LABEL[b.route]}</span>
                      <span role="cell" className="v-td-status"><Badge tone={s.tone}>{s.text}</Badge></span>
                    </div>
                  );
                })}
              </div>
              {load.next ? <Button variant="ghost" size="sm" loading={more} onClick={() => void loadMore()}>Show older</Button> : null}
              <Text variant="caption" color="muted" as="p">You see the first name, party size and time only. Use guests&apos; details only for that booking, and delete them after 90 days (venue terms).</Text>
            </>
          )
        ) : null}
      </Section>
    </div>
  );
}

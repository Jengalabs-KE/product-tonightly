import { ActionForm } from "@/src/components/ActionForm.tsx";
import { EMPTY, EmptyLine } from "@/src/components/Empty.tsx";
import { bookingEvents, stuckBookings } from "@/src/server/data.ts";
import { requireStaff } from "@/src/server/session.ts";
import { formatTime, money, relative, show } from "@/src/lib/format.ts";

export const metadata = { title: "Bookings desk" };

const WHY: Record<string, string> = {
  human_review: "Unclear venue reply: read it and decide",
  no_reply: "No answer in 45 minutes",
  send_failed: "Could not send: call the venue",
  needs_info: "The venue asked something only the organiser can answer",
  clarifying: "Waiting for a one-word confirm",
};

function windowText(w: unknown): string {
  if (typeof w !== "string") return "the requested time only";
  const m = w.match(/^[[(]"?([^",]+)"?,"?([^")\]]+)"?[\])]$/);
  return m ? `${formatTime(m[1])} – ${formatTime(m[2])}` : w;
}

export default async function Bookings() {
  const staff = await requireStaff("bookings");
  const list = await stuckBookings(staff);
  const events = await bookingEvents(staff, list.map((b) => String(b.id)));
  const byBooking = new Map<string, typeof events>();
  for (const e of events) byBooking.set(String(e.booking_id), [...(byBooking.get(String(e.booking_id)) ?? []), e]);
  return (
    <>
      <h1>Bookings desk</h1>
      <p className="muted">
        Bookings a person must look at, most urgent first. Desk hours 10:00–23:00. A booking is confirmed only by the venue&apos;s clear yes or by you after hearing one. A different time goes back to
        the organiser: it is always their tap. Nothing is sent from here; the Plan is told when the state changes.
      </p>
      {list.length === 0 ? (
        <EmptyLine text={EMPTY.bookings} testId="no-bookings" />
      ) : (
        list.map((b) => {
          const place = (Array.isArray(b.places) ? b.places[0] : b.places) as { name: string; phone: string | null } | null;
          const hist = byBooking.get(String(b.id)) ?? [];
          return (
            <div key={String(b.id)} className="panel" data-testid="booking-row">
              <div className="spread">
                <div>
                  <strong>{place?.name ?? "Venue"}</strong> · table for {show(b.party_size)} · {formatTime(b.requested_slot as string)} <span className="badge">{show(b.code)}</span>
                </div>
                <span className={`badge ${b.state === "human_review" ? "bad" : "warn"}`}>{show(b.state)}</span>
              </div>
              <p className="small muted">
                {WHY[String(b.state)] ?? "Waiting on the venue"} · window {windowText(b.acceptable_window)} · hard stop {relative(b.hard_stop_at as string | null)} · attempt {show(b.attempt)} ·
                messages {show(b.message_count)} of 6{Number(b.deposit_asked_minor) > 0 ? ` · deposit asked ${money(b.deposit_asked_minor as number, String(b.currency ?? "KES"))}` : ""}
                {place?.phone ? ` · venue phone ${place.phone}` : ""}
              </p>
              {b.notes ? <p className="small">Note: {show(b.notes)}</p> : null}
              {hist.length ? (
                <p className="small muted">
                  {hist
                    .slice(0, 6)
                    .map((e) => `${show(e.from_state)} → ${show(e.to_state)} (${show(e.cause)}, ${formatTime(e.created_at as string)})`)
                    .join(" · ")}
                </p>
              ) : null}
              <div className="row">
                <ActionForm action="booking.resolve" fixed={{ bookingId: b.id, outcome: "confirm", expectedVersion: b.state_version }} submit="Confirm" inline>
                  <div className="admin-field">
                    <input name="slot" type="datetime-local" data-type="datetime" aria-label="Confirmed time (Nairobi)" required />
                  </div>
                  <div className="admin-field">
                    <input name="note" placeholder="What the venue said (required)" aria-label="What the venue said" required minLength={3} />
                  </div>
                </ActionForm>
                <ActionForm action="booking.resolve" fixed={{ bookingId: b.id, outcome: "decline", expectedVersion: b.state_version }} submit="Venue said no" variant="danger" inline>
                  <div className="admin-field">
                    <input name="note" placeholder="What they said (required)" aria-label="Why declined" required minLength={3} />
                  </div>
                </ActionForm>
                {b.state !== "needs_info" ? (
                  <ActionForm action="booking.resolve" fixed={{ bookingId: b.id, outcome: "needs_info", expectedVersion: b.state_version }} submit="Ask the organiser" variant="plain" inline>
                    <div className="admin-field">
                      <input name="note" placeholder="The question for the organiser (required)" aria-label="Question for the organiser" required minLength={3} />
                    </div>
                  </ActionForm>
                ) : null}
              </div>
            </div>
          );
        })
      )}
    </>
  );
}

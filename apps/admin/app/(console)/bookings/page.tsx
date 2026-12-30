import { ActionForm } from "@/src/components/ActionForm.tsx";
import { bookingEvents, bookingReplies, handoffOf, staffNames, stuckBookings } from "@/src/server/data.ts";
import { requireStaff } from "@/src/server/session.ts";
import { formatTime, money, relative, show } from "@/src/lib/format.ts";
import { BOOKING_CAUSE, BOOKING_STATE, inWords } from "@/src/lib/words.ts";

export const metadata = { title: "Bookings desk" };

/** How the reply reader took the venue's words. The desk decides; this is a hint. */
const READ_AS: Record<string, string> = {
  yes: "yes",
  yes_unsure: "probably yes",
  no: "no",
  other_time: "another time",
  needs_info: "a question",
  deposit: "asks for a deposit",
  stop: "stop messaging",
  unclear: "unclear",
};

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
  const ids = list.map((b) => String(b.id));
  // Names are read only when a colleague holds one of them.
  const held = list.some((b) => ![undefined, null, staff.userId].includes(handoffOf(b)?.holder));
  const [events, replies, names] = await Promise.all([bookingEvents(staff, ids), bookingReplies(staff, ids), held ? staffNames(staff) : ({} as Record<string, string>)]);
  const byBooking = new Map<string, typeof events>();
  for (const e of events) byBooking.set(String(e.booking_id), [...(byBooking.get(String(e.booking_id)) ?? []), e]);
  return (
    <>
      <h1>Bookings desk</h1>
      <p className="muted">
        Bookings a person must look at, most urgent first. Desk hours 10:00–23:00. A booking is confirmed only by the venue&apos;s clear yes or by you after hearing one. A different time goes back to
        the organiser: it is always their tap. Nothing is sent from here; the Plan is told when the state changes. Take over a booking to stop the booking agent acting on it: the organiser is told, and
        only you can resolve it until you put it back.
      </p>
      {list.length === 0 ? (
        <p className="muted">No bookings waiting for the desk.</p>
      ) : (
        list.map((b) => {
          const place = (Array.isArray(b.places) ? b.places[0] : b.places) as { name: string; phone: string | null } | null;
          const hist = byBooking.get(String(b.id)) ?? [];
          const handoff = handoffOf(b);
          const mine = handoff?.holder === staff.userId;
          const said = replies.filter((r) => String(r.booking_id) === String(b.id)).slice(0, 3);
          const othersHaveIt = Boolean(handoff?.holder) && !mine;
          return (
            <div key={String(b.id)} className="panel" data-testid="booking-row">
              <div className="spread">
                <div>
                  <strong>{place?.name ?? "Venue"}</strong> · table for {show(b.party_size)}{b.table_name ? ` under ${String(b.table_name)}` : ""} · {formatTime(b.requested_slot as string)} <span className="badge">{show(b.code)}</span>
                </div>
                <span className={`badge ${b.state === "human_review" ? "bad" : "warn"}`}>{inWords(BOOKING_STATE, b.state)}</span>
              </div>
              {handoff?.holder ? (
                <p className="small" data-testid="desk-holder">
                  {mine ? "You have this booking" : `${names[handoff.holder] ?? "Someone else on the desk"} has this booking`}
                  {handoff.taken_at ? ` since ${formatTime(handoff.taken_at)}` : ""}.
                </p>
              ) : handoff?.with_desk ? (
                <p className="small" data-testid="desk-put-back">Put back in the queue. It stays with the desk: the booking agent does nothing with it.</p>
              ) : handoff?.asked_at ? (
                <p className="small" data-testid="desk-asked">The booking agent handed this to the desk {relative(handoff.asked_at)}.</p>
              ) : null}
              {handoff?.question ? <p className="small">Asked the organiser: {handoff.question}</p> : null}
              <p className="small muted">
                {WHY[String(b.state)] ?? "Waiting on the venue"} · window {windowText(b.acceptable_window)} · hard stop {relative(b.hard_stop_at as string | null)} · attempt {show(b.attempt)} ·
                messages {show(b.message_count)} of 6{Number(b.deposit_asked_minor) > 0 ? ` · deposit asked ${money(b.deposit_asked_minor as number, String(b.currency ?? "KES"))}` : ""}
                {place?.phone ? ` · venue phone ${place.phone}` : ""}
              </p>
              {b.notes ? <p className="small">Note: {show(b.notes)}</p> : null}
              {said.map((r) => (
                <p key={String(r.id)} className="small" data-testid="venue-reply">
                  The venue wrote {formatTime(r.created_at as string)}: {r.body ? `“${String(r.body)}”` : "(words no longer kept)"} · read as{" "}
                  {READ_AS[String(r.parsed_answer)] ?? "not read"}
                </p>
              ))}
              {hist.length ? (
                <p className="small muted">
                  {hist
                    .slice(0, 6)
                    .map((e) => `${inWords(BOOKING_STATE, e.from_state)} → ${inWords(BOOKING_STATE, e.to_state)} (${inWords(BOOKING_CAUSE, e.cause)}, ${formatTime(e.created_at as string)})`)
                    .join(" · ")}
                </p>
              ) : null}
              {!b.demo && !handoff?.holder ? (
                <p className="small muted" data-testid="no-take-over">
                  No “Take over” here: only bookings at demo venues can be taken over today. Resolve this one below.
                </p>
              ) : null}
              <div className="row">
                {b.demo && !handoff?.holder ? (
                  <ActionForm action="booking.takeOver" fixed={{ bookingId: b.id, expectedVersion: b.state_version }} submit="Take over" inline />
                ) : null}
                {handoff?.holder && (mine || staff.roles.includes("founder")) ? (
                  <ActionForm action="booking.release" fixed={{ bookingId: b.id, expectedVersion: b.state_version }} submit="Put back" variant="plain" inline />
                ) : null}
              </div>
              {othersHaveIt ? null : (
              <div className="row">
                <ActionForm action="booking.resolve" fixed={{ bookingId: b.id, outcome: "confirm", expectedVersion: b.state_version }} submit="Confirm" inline>
                  <div className="field">
                    <input name="slot" type="datetime-local" data-type="datetime" aria-label="Confirmed time (Nairobi)" required />
                  </div>
                  <div className="field">
                    <input name="note" placeholder="What the venue said (required)" aria-label="What the venue said" required minLength={3} />
                  </div>
                </ActionForm>
                <ActionForm action="booking.resolve" fixed={{ bookingId: b.id, outcome: "decline", expectedVersion: b.state_version }} submit="Venue said no" variant="danger" inline>
                  <div className="field">
                    <input name="note" placeholder="What they said (required)" aria-label="Why declined" required minLength={3} />
                  </div>
                </ActionForm>
                <ActionForm action="booking.resolve" fixed={{ bookingId: b.id, outcome: "needs_info", expectedVersion: b.state_version }} submit="Ask the organiser" variant="plain" inline>
                  <div className="field">
                    <input name="note" placeholder="The question for the organiser (required)" aria-label="Question for the organiser" required minLength={3} />
                  </div>
                </ActionForm>
              </div>
              )}
            </div>
          );
        })
      )}
    </>
  );
}

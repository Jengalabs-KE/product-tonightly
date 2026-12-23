import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/src/components/ActionForm.tsx";
import { Countdown } from "@/src/components/Countdown.tsx";
import { listingSearch, takedownDetail } from "@/src/server/data.ts";
import { requireStaff } from "@/src/server/session.ts";
import { isClosedTakedown, parseTakedownRule } from "@/src/lib/countdown.ts";
import { formatTime, show } from "@/src/lib/format.ts";
import { TargetPicker, type Pick } from "./TargetPicker.tsx";

export const metadata = { title: "Takedown" };

export default async function TakedownPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ q?: string }> }) {
  const staff = await requireStaff("takedowns");
  const { id } = await params;
  const { q } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const d = await takedownDetail(staff, id);
  if (!d) notFound();
  const t = d.t;
  const closed = isClosedTakedown(String(t.state));
  const rule = parseTakedownRule(d.rule);
  const found = q ? await listingSearch(staff, q) : { places: [], events: [], activities: [] };
  const current: Pick[] = [
    ...d.activities.map((a) => ({ table: "activities" as const, id: String(a.id), label: `${String(a.title)} (${String(a.listing_status)})` })),
    ...d.places.map((p) => ({ table: "places" as const, id: String(p.id), label: `${String(p.name)} (${String(p.listing_status)})` })),
    ...d.events.map((e) => ({ table: "events" as const, id: String(e.id), label: `${String(e.title)}, ${formatTime(e.starts_at as string)} (${String(e.listing_status)})` })),
    // A reported album photo is named by its id only: staff never read the photo row or file here.
    ...d.targets
      .filter((x): x is { table: string; id: string } => !!x && typeof x === "object" && (x as { table?: string }).table === "plan_album_photos")
      .map((x) => ({ table: "plan_album_photos" as const, id: String(x.id), label: `Album photo ${String(x.id).slice(0, 8)}` })),
  ];
  const foundPicks: Pick[] = [
    ...d.atVenue.map((e) => ({ table: "events" as const, id: String(e.id), label: `${String(e.title)}, ${formatTime(e.starts_at as string)} (at this venue)` })),
    ...found.activities.map((a) => ({ table: "activities" as const, id: String(a.id), label: `${String(a.title)}, ${String(a.kind)}` })),
    ...found.places.map((p) => ({ table: "places" as const, id: String(p.id), label: `${String(p.name)}, ${show(p.address)}` })),
    ...found.events.filter((e) => !d.atVenue.some((a) => a.id === e.id)).map((e) => ({ table: "events" as const, id: String(e.id), label: `${String(e.title)}, ${formatTime(e.starts_at as string)}` })),
  ];
  const links = d.targets.filter((x): x is string => typeof x === "string");
  const isFounder = staff.roles.includes("founder");

  return (
    <>
      <div className="spread">
        <h1>{show(t.subject ?? "Takedown request")}</h1>
        <Countdown receivedAt={String(t.received_at)} dueAt={String(t.due_at)} state={String(t.state)} rule={rule} />
      </div>
      <p className="row small">
        <span className="badge">{show(t.state)}</span>
        {t.legal_notice ? <span className="badge bad">legal notice: tell the founder today</span> : null}
        {t.requester_verified ? <span className="badge ok">verified requester: hide first</span> : <span className="badge">requester not verified</span>}
        <span className="muted">
          via {show(t.channel)} · {show(t.request_type ?? t.scope)} · from a {show(t.relation ?? "requester")} · received {formatTime(t.received_at as string)} · due {formatTime(t.due_at as string)}
        </span>
      </p>
      <div className="grid2">
        <section className="stack">
          <div className="panel">
            <h3>What they asked</h3>
            <p style={{ whiteSpace: "pre-wrap" }}>{show(t.details)}</p>
            {links.map((l) => (
              <p key={l} className="small">
                <a href={l} target="_blank" rel="noreferrer noopener">
                  {l}
                </a>
              </p>
            ))}
            <p className="small muted">
              The requester&apos;s contact ({show(t.contact_type ?? "unknown")}) is sealed and not shown here. Sending the reply from the API is not built yet (B09 and B24); until then the founder
              sends it from the team inbox, then marks it sent here.
            </p>
          </div>
          <div className="panel">
            <h3>Listings this covers</h3>
            <form className="inline-form" style={{ marginBottom: 8 }}>
              <div className="field">
                <input name="q" defaultValue={q ?? ""} placeholder="Find a place, event or thing to do by name" aria-label="Find a listing" />
              </div>
              <button type="submit">Find</button>
            </form>
            {d.atVenue.length ? (
              <p className="small muted">
                This venue has {d.atVenue.length} upcoming event{d.atVenue.length === 1 ? "" : "s"}. They stay listed, without the venue&apos;s name, unless you tick them too.
              </p>
            ) : null}
            <TargetPicker requestId={id} links={links} current={current} found={foundPicks} closed={closed} />
          </div>
          {d.optouts.length ? (
            <div className="panel">
              <h3>Opt-outs from this request</h3>
              {d.optouts.map((o) => (
                <p key={String(o.id)} className="small">
                  {String(o.scope)}: <code>{String(o.pattern)}</code> since {formatTime(o.since as string)}
                </p>
              ))}
            </div>
          ) : null}
        </section>
        <section className="stack">
          {!closed ? (
            <>
              <div className="panel">
                <h3>Act</h3>
                <p className="small muted">Hide takes it out of feeds, search, Ask and share pages at once. Remove is final. Add &ldquo;never read me&rdquo; to stop future reads.</p>
                <ActionForm action="takedown.act" fixed={{ requestId: id }} submit="Do it" testId="takedown-act">
                  <div className="field">
                    <label htmlFor="ta-action">Action</label>
                    <select id="ta-action" name="action" defaultValue={t.state === "received" ? "hide" : "remove"}>
                      {t.state === "received" || t.state === "escalated" ? <option value="hide">Hide now</option> : null}
                      <option value="remove">Remove (final)</option>
                      <option value="correct">Corrected (fixed in the editors)</option>
                      <option value="reject">Reject, with a reason{t.legal_notice ? " (founder only)" : ""}</option>
                      <option value="escalate">Escalate to the founder</option>
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="ta-reason">Reason (needed to reject or escalate)</label>
                    <input id="ta-reason" name="reason" />
                  </div>
                  <div className="field">
                    <label htmlFor="ta-opt">Never read again (optional)</label>
                    <input id="ta-opt" name="optoutPattern" placeholder="domain, handle, venue or link" />
                  </div>
                  <div className="field">
                    <label htmlFor="ta-scope">Opt-out scope</label>
                    <select id="ta-scope" name="optoutScope" defaultValue="">
                      <option value="">—</option>
                      <option value="domain">Domain</option>
                      <option value="handle">Handle</option>
                      <option value="venue">Venue</option>
                      <option value="url">One link</option>
                    </select>
                  </div>
                </ActionForm>
              </div>
              {isFounder ? (
                <div className="panel">
                  <h3>Whole source</h3>
                  <p className="small">
                    If this request covers a whole source, use the kill switch on <Link href="/sources">Sources</Link> and give this request&apos;s ID: <code>{id}</code>.
                  </p>
                </div>
              ) : null}
            </>
          ) : (
            <div className="panel">
              <h3>Decided</h3>
              <p>
                {show(t.state)}: {show(t.decision_reason)}
              </p>
              {t.reply_sent ? (
                <p className="badge ok">Reply sent</p>
              ) : (
                <ActionForm action="takedown.replySent" fixed={{ requestId: id }} submit="Mark the reply as sent" />
              )}
              <p className="small muted">The reply says what was done and offers a free claimed page.</p>
            </div>
          )}
        </section>
      </div>
    </>
  );
}

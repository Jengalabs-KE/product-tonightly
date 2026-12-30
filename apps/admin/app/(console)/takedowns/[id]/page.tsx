import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/src/components/ActionForm.tsx";
import { Countdown } from "@/src/components/Countdown.tsx";
import { listingSearch, takedownDetail } from "@/src/server/data.ts";
import { requireStaff } from "@/src/server/session.ts";
import { isClosedTakedown, parseTakedownRule, takedownState } from "@/src/lib/countdown.ts";
import { formatTime, show } from "@/src/lib/format.ts";
import { LISTING_STATUS, TAKEDOWN_ASK, TAKEDOWN_ASKER, TAKEDOWN_CHANNEL, TAKEDOWN_STATE, inWords } from "@/src/lib/words.ts";
import { TakedownActForm } from "./TakedownActForm.tsx";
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
  const found = q ? await listingSearch(staff, q) : { places: [], events: [], activities: [], cut: [] };
  const current: Pick[] = [
    ...d.activities.map((a) => ({ table: "activities" as const, id: String(a.id), label: `${String(a.title)} (${inWords(LISTING_STATUS, a.listing_status)})` })),
    ...d.places.map((p) => ({ table: "places" as const, id: String(p.id), label: `${String(p.name)} (${inWords(LISTING_STATUS, p.listing_status)})` })),
    ...d.events.map((e) => ({ table: "events" as const, id: String(e.id), label: `${String(e.title)}, ${formatTime(e.starts_at as string)} (${inWords(LISTING_STATUS, e.listing_status)})` })),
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
        <span className="badge">{inWords(TAKEDOWN_STATE, takedownState(t))}</span>
        {t.legal_notice ? <span className="badge bad">legal notice: tell the founder today</span> : null}
        {t.requester_verified ? <span className="badge ok">verified requester: hide first</span> : <span className="badge">requester not verified</span>}
        <span className="muted">
          via {inWords(TAKEDOWN_CHANNEL, t.channel)} · asks: {inWords(TAKEDOWN_ASK, t.request_type ?? t.scope)} · from {t.relation ? inWords(TAKEDOWN_ASKER, t.relation) : "the requester"} · received {formatTime(t.received_at as string)} · due {formatTime(t.due_at as string)}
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
              The requester&apos;s contact ({show(t.contact_type ?? "unknown")}) is sealed and not shown here. The app cannot send the reply yet: the founder sends it from the team inbox, then marks
              it sent here.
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
            {q && !(found.places.length || found.events.length || found.activities.length) ? (
              <p className="small" data-testid="nothing-found">
                {q.trim().length < 2 ? "Type at least 2 letters to search." : `Nothing found for “${q.trim()}”.`}
              </p>
            ) : null}
            {found.cut.length ? (
              <p className="small" data-testid="more-found">
                There are more {found.cut.join(" and ")} with this name than are shown here. Type more of the name.
              </p>
            ) : null}
            {d.atVenue.length ? (
              <p className="small muted">
                This venue has {d.atVenue.length} upcoming event{d.atVenue.length === 1 ? "" : "s"}. They stay listed, with its name, unless you tick them too.
              </p>
            ) : null}
            <TargetPicker requestId={id} links={links} current={current} found={foundPicks} merges={d.merges.map((m) => [m.kept_id, m.merged_id])} hidden={!!t.hidden_at} closed={closed} />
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
                <p className="small muted">Hide takes it out of feeds, search, Ask, lists and its own page at once, and out of the sitemap within half a minute. Remove is final. Add &ldquo;never read me&rdquo; to stop future reads.</p>
                <TakedownActForm requestId={id} canHide={(t.state === "received" || t.state === "escalated") && !t.hidden_at} legalNotice={!!t.legal_notice} />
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
                {inWords(TAKEDOWN_STATE, t.state)}: {t.decision_reason ? show(t.decision_reason) : "no reason was recorded"}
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

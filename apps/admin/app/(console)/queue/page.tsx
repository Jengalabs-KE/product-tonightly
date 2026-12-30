import Link from "next/link";
import { queueList, spotChecksOpen } from "@/src/server/data.ts";
import { requireStaff } from "@/src/server/session.ts";
import { REASON_LABELS, isUrgent } from "@/src/lib/queue.ts";
import { formatTime, relative } from "@/src/lib/format.ts";
import { brandWords } from "@/src/lib/brandWords.ts";
import { ActionForm } from "@/src/components/ActionForm.tsx";
import { canUseCollections } from "@/src/collections/contract.ts";
import { DiscoveryPanel } from "./DiscoveryPanel.tsx";
import { QUEUE_KIND, inWords } from "@/src/lib/words.ts";

export const metadata = { title: "Verification queue" };

export default async function Queue({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const staff = await requireStaff("queue");
  const sp = await searchParams;
  const [items, spots] = await Promise.all([
    queueList(staff, { kind: sp.kind || undefined, category: sp.category || undefined, reason: sp.reason || undefined, mine: sp.mine === "1" }),
    spotChecksOpen(staff),
  ]);
  const first = items[0];
  const filtered = !!(sp.kind || sp.category || sp.reason || sp.mine === "1");
  return (
    <>
      <div className="spread">
        <h1>Verification queue</h1>
        <div className="row">
          {canUseCollections(staff.roles) ? (
            <Link className="button" href="/collections" data-testid="to-collections">
              Collections →
            </Link>
          ) : null}
          {first ? (
            <Link className="button primary" href={`/queue/${first.id}`} data-testid="start">
              Start with the most urgent →
            </Link>
          ) : null}
        </div>
      </div>
      <p className="muted small">
        Events in the next 48 hours first. Open an item and use the keys: <kbd>a</kbd> approve, <kbd>e</kbd> edit, <kbd>m</kbd> merge, <kbd>r</kbd> reject,{" "}
        <kbd>h</kbd> hold, <kbd>j</kbd>/<kbd>k</kbd> next and previous.
      </p>
      <form className="inline-form" style={{ margin: "12px 0" }}>
        <div className="field">
          <label htmlFor="kind">Kind</label>
          <select id="kind" name="kind" defaultValue={sp.kind ?? ""}>
            <option value="">All</option>
            <option value="event">Events</option>
            <option value="place">Places</option>
            <option value="venue_change">Venue changes</option>
            <option value="deal">Deals</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="category">Category</label>
          <input id="category" name="category" defaultValue={sp.category ?? ""} placeholder="nightlife, food…" />
        </div>
        <div className="field">
          <label htmlFor="reason">Reason</label>
          <select id="reason" name="reason" defaultValue={sp.reason ?? ""}>
            <option value="">All</option>
            {Object.entries(REASON_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div className="field" style={{ minWidth: 0, flex: 0 }}>
          <label htmlFor="mine">Mine</label>
          <input id="mine" type="checkbox" name="mine" value="1" defaultChecked={sp.mine === "1"} />
        </div>
        <button type="submit">Filter</button>
      </form>

      <table data-testid="queue-table">
        <thead>
          <tr>
            <th>Item</th>
            <th>Kind</th>
            <th>Why a person</th>
            <th>Starts</th>
            <th>Due</th>
            <th>Source</th>
            <th className="num">Conf.</th>
          </tr>
        </thead>
        <tbody>
          {items.length === 0 ? (
            <tr>
              <td colSpan={7} className="muted">
                {filtered ? <>Nothing matches this filter. <Link href="/queue">Show everything waiting</Link></> : "Nothing waiting. The queue is clear."}
              </td>
            </tr>
          ) : (
            items.map((q) => (
              <tr key={q.id} data-testid="queue-row" data-urgent={isUrgent(q) ? "1" : "0"}>
                <td>
                  <Link href={`/queue/${q.id}`}>{q.kind === "venue_change" ? `Venue change: ${String(q.fields?.type ?? "").replaceAll("_", " ")}` : String(q.fields?.title ?? q.fields?.name ?? "Untitled")}</Link>
                  {q.assigned_to ? <span className="badge" style={{ marginLeft: 6 }}>{q.assigned_to === staff.userId ? "yours" : "taken"}</span> : null}
                </td>
                <td>{inWords(QUEUE_KIND, q.kind)}</td>
                <td>
                  {q.reason_codes.map((r) => (
                    <span key={r} className="badge" style={{ marginRight: 4 }}>
                      {REASON_LABELS[r] ?? r}
                    </span>
                  ))}
                </td>
                <td>{q.starts_at ? <span className={isUrgent(q) ? "badge bad" : undefined}>{formatTime(q.starts_at)}</span> : "—"}</td>
                <td>{relative(q.due_by)}</td>
                <td>
                  {q.source_name ? brandWords(q.source_name) : q.source_name}
                  {q.source_human_only ? <span className="badge warn" style={{ marginLeft: 4 }}>human-only</span> : null}
                </td>
                <td className="num">{q.confidence?.toFixed(2) ?? "—"}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>

      <h2>Spot checks</h2>
      <p className="muted small">A random 5% of what was published automatically, checked by a person each day. Too many wrong from one source sends it to human-only.</p>
      {spots.length === 0 ? (
        <p className="muted">No spot checks waiting.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Item</th>
              <th>Sampled</th>
              <th>Your check</th>
            </tr>
          </thead>
          <tbody>
            {spots.map((s) => (
              <tr key={String(s.id)}>
                <td>
                  <Link href={`/${s.item_table === "events" ? "events" : "places"}/${String(s.item_id)}`}>
                    {String(s.item_table)} {String(s.item_id).slice(0, 8)}
                  </Link>
                </td>
                <td>{formatTime(String(s.sampled_at))}</td>
                <td>
                  <div className="row">
                    <ActionForm action="queue.spotCheck" fixed={{ checkId: s.id, correct: true }} submit="Correct" variant="plain" />
                    <ActionForm action="queue.spotCheck" fixed={{ checkId: s.id, correct: false }} submit="Wrong" variant="danger" inline>
                      <div className="field">
                        <input name="errorType" placeholder="What was wrong" aria-label="What was wrong" required />
                      </div>
                    </ActionForm>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <DiscoveryPanel staff={staff} />
    </>
  );
}

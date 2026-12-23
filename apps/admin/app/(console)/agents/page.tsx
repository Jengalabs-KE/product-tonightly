import { ActionForm } from "@/src/components/ActionForm.tsx";
import { agentOverview, staffNames } from "@/src/server/data.ts";
import { requireStaff } from "@/src/server/session.ts";
import { AGENTS } from "@/src/contract/admin.ts";
import { formatTime, show, usd } from "@/src/lib/format.ts";

export const metadata = { title: "Agents" };

export default async function Agents() {
  const staff = await requireStaff("agents");
  const [d, names] = await Promise.all([agentOverview(staff), staffNames(staff)]);
  const who = (uid: unknown) => (typeof uid === "string" ? (names[uid] ?? `staff ${uid.slice(0, 8)}`) : "system");
  const everything = d.active.find((p) => p.scope === "all");
  return (
    <>
      <h1>Agents</h1>
      {everything ? (
        <p className="msg bad" data-testid="pause-all-on">
          Everything is paused: {show(everything.reason)} (by {who(everything.set_by)}, {formatTime(everything.created_at as string)}).
        </p>
      ) : null}
      <p className="muted">Tilly&apos;s runs in the last 24 hours, every logged step that messaged a venue, changed a booking or touched a payment, and the pause switches. An agent checks the switches each time it starts work and before each message to a venue. While Tilly is paused, people read that it is off for now. Pausing moderation changes nothing yet: the automatic holds on Takes are safety rules and stay on.</p>
      <h2>Last 24 hours</h2>
      <table>
        <thead>
          <tr>
            <th>Agent</th>
            <th className="num">Runs</th>
            <th className="num">Failed or refused</th>
            <th className="num">Cost</th>
            <th className="num">Median time</th>
          </tr>
        </thead>
        <tbody>
          {d.byAgent.length === 0 ? (
            <tr>
              <td colSpan={5} className="muted">No runs in the last 24 hours.</td>
            </tr>
          ) : (
            d.byAgent.map((a) => {
              const sorted = [...a.latency].sort((x, y) => x - y);
              const med = sorted.length ? sorted[Math.floor(sorted.length / 2)] : null;
              return (
                <tr key={a.agent}>
                  <td>{a.agent}</td>
                  <td className="num">{a.runs}</td>
                  <td className="num">{a.failed}</td>
                  <td className="num">{usd(a.cost)}</td>
                  <td className="num">{med ? `${(med / 1000).toFixed(1)} s` : "—"}</td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>

      <h2>Pause switches</h2>
      <div className="grid2">
        <div>
          <table data-testid="pauses">
            <thead>
              <tr>
                <th>Scope</th>
                <th>Why</th>
                <th>Until</th>
                <th>Lift</th>
              </tr>
            </thead>
            <tbody>
              {d.active.length === 0 ? (
                <tr>
                  <td colSpan={4} className="muted">Nothing is paused.</td>
                </tr>
              ) : (
                d.active.map((p) => (
                  <tr key={String(p.id)}>
                    <td>
                      <span className="badge warn">{show(p.scope)}</span> {show(p.target ?? "everything")}
                    </td>
                    <td className="small">
                      {show(p.reason)}
                      <div className="muted">
                        {who(p.set_by)} · {formatTime(p.created_at as string)}
                      </div>
                    </td>
                    <td className="small">{p.until ? formatTime(p.until as string) : "until lifted"}</td>
                    <td>
                      <ActionForm action="pause.lift" fixed={{ pauseId: p.id }} submit="Lift" variant="plain" inline>
                        <div className="field">
                          <input name="reason" placeholder="Why (required)" aria-label="Why lift" required minLength={3} />
                        </div>
                      </ActionForm>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="panel">
          <h3>Pause</h3>
          <ActionForm action="pause.set" submit="Pause" variant="danger" testId="pause-set">
            <div className="field">
              <label htmlFor="p-scope">What</label>
              <select id="p-scope" name="scope" defaultValue="agent">
                <option value="agent">One agent</option>
                <option value="venue">One venue (its automation)</option>
                <option value="city">One city</option>
                <option value="all">Everything</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="p-target">Which (agent name, venue place ID or city slug; empty for everything)</label>
              <input id="p-target" name="target" list="agents-list" />
              <datalist id="agents-list">
                {AGENTS.map((a) => (
                  <option key={a} value={a} />
                ))}
                <option value="nairobi" />
              </datalist>
            </div>
            <div className="field">
              <label htmlFor="p-reason">Why</label>
              <input id="p-reason" name="reason" required minLength={3} />
            </div>
            <div className="field">
              <label htmlFor="p-until">Until (Nairobi time, optional)</label>
              <input id="p-until" name="until" type="datetime-local" data-type="datetime" />
            </div>
          </ActionForm>
        </div>
      </div>

      <h2>Audit trail (last 100 steps)</h2>
      <table className="small">
        <thead>
          <tr>
            <th>#</th>
            <th>When</th>
            <th>Actor</th>
            <th>Action</th>
            <th>Target</th>
            <th>Approval</th>
            <th>Result</th>
          </tr>
        </thead>
        <tbody>
          {d.actions.length === 0 ? (
            <tr>
              <td colSpan={7} className="muted">No agent actions yet.</td>
            </tr>
          ) : (
            d.actions.map((a) => (
              <tr key={String(a.seq)}>
                <td className="mono">{String(a.seq)}</td>
                <td>{formatTime(a.created_at as string)}</td>
                <td>{show(a.actor)}</td>
                <td>{show(a.action)}</td>
                <td className="mono">
                  {show(a.target_table)} {a.target_id ? String(a.target_id).slice(0, 8) : ""}
                </td>
                <td className="mono">{a.approval_id ? String(a.approval_id).slice(0, 8) : "—"}</td>
                <td>
                  <span className={`badge ${a.result === "done" ? "ok" : a.result === "refused" ? "warn" : "bad"}`}>{show(a.result)}</span> {a.refusal_reason ? show(a.refusal_reason) : ""}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
      {d.ended.length ? (
        <>
          <h2>Ended pauses</h2>
          <table className="small">
            <tbody>
              {d.ended.map((p) => (
                <tr key={String(p.id)}>
                  <td>
                    {show(p.scope)} {show(p.target ?? "everything")}
                  </td>
                  <td>{show(p.reason)}</td>
                  <td>ended {formatTime(p.until as string)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}
    </>
  );
}

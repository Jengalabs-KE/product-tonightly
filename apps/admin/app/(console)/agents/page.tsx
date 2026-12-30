import { ActionForm } from "@/src/components/ActionForm.tsx";
import { agentOverview, placeSearch, staffNames } from "@/src/server/data.ts";
import { requireStaff } from "@/src/server/session.ts";
import { AGENTS } from "@/src/contract/admin.ts";
import { formatTime, show, usd } from "@/src/lib/format.ts";
import { ACTION_RESULT, AGENT, inWords, runOutcomeWords } from "@/src/lib/words.ts";

export const metadata = { title: "Agents" };

export default async function Agents({ searchParams }: { searchParams?: Promise<{ venue?: string }> }) {
  const staff = await requireStaff("agents");
  const venue = ((await searchParams)?.venue ?? "").trim();
  const [d, names, found] = await Promise.all([agentOverview(staff), staffNames(staff), venue.length >= 2 ? placeSearch(staff, venue) : []]);
  const isFounder = staff.roles.includes("founder");
  const targetName = (p: Record<string, unknown>) =>
    p.scope === "venue" ? (d.venueNames[String(p.target)] ?? show(p.target)) : p.scope === "agent" ? inWords(AGENT, p.target) : show(p.target ?? "everything");
  const twice = (p: Record<string, unknown>) => d.active.some((o) => o.id !== p.id && o.scope === p.scope && o.target === p.target);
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
                  <td>{inWords(AGENT, a.agent)}</td>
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
      <p className="small muted" data-testid="broken-runs">A run that broke part-way leaves no row here, so it is in none of these counts.</p>
      {d.failedRuns.length ? (
        <>
          <h3 style={{ marginTop: 12 }}>Failed or refused runs, newest first{d.failedRuns.length === 20 ? " (the last 20)" : ""}</h3>
          <table className="small" data-testid="failed-runs">
            <thead>
              <tr>
                <th>When</th>
                <th>Agent</th>
                <th>What was recorded</th>
                <th>Run</th>
              </tr>
            </thead>
            <tbody>
              {d.failedRuns.map((r) => (
                <tr key={r.id}>
                  <td>{formatTime(r.started_at)}</td>
                  <td>{inWords(AGENT, r.agent)}</td>
                  <td>{runOutcomeWords(r.outcome)}</td>
                  <td className="mono">{r.id}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}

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
                      <span className="badge warn">{show(p.scope)}</span> {targetName(p)}
                      {twice(p) ? <div className="small muted">Paused more than once: it stays paused until every one of these is lifted.</div> : null}
                    </td>
                    <td className="small">
                      {show(p.reason)}
                      <div className="muted">
                        {who(p.set_by)} · {formatTime(p.created_at as string)}
                      </div>
                    </td>
                    <td className="small">{p.until ? formatTime(p.until as string) : "until lifted"}</td>
                    <td>
                      {p.scope === "all" && !isFounder ? (
                        <span className="small muted">Only the founder lifts this one.</span>
                      ) : (
                        <ActionForm action="pause.lift" fixed={{ pauseId: p.id }} submit="Lift" variant="plain" inline>
                          <div className="field">
                            <input name="reason" placeholder="Why (required)" aria-label="Why lift" required minLength={3} />
                          </div>
                        </ActionForm>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="panel">
          <h3>Pause</h3>
          <ActionForm action="pause.set" submit="Pause" variant="danger" testId="pause-set"
            confirmWhen={{ field: "scope", is: "all", ask: "Pause everything? Tilly stops for everybody, and only the founder can lift it early." }}>
            <div className="field">
              <label htmlFor="p-scope">What</label>
              <select id="p-scope" name="scope" defaultValue="agent">
                <option value="agent">One agent</option>
                <option value="city">One city</option>
                <option value="all">Everything</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="p-target">Which (agent name or city slug; empty for everything)</label>
              <input id="p-target" name="target" list="agents-list" />
              <datalist id="agents-list">
                {AGENTS.map((a) => (
                  <option key={a} value={a}>{inWords(AGENT, a)}</option>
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

          <h3 style={{ marginTop: 16 }}>Pause one venue (its automation)</h3>
          <form className="inline-form" style={{ marginBottom: 8 }}>
            <div className="field">
              <input name="venue" defaultValue={venue} placeholder="Find the venue by name" aria-label="Find the venue by name" />
            </div>
            <button type="submit">Find venue</button>
          </form>
          {found.length >= 50 ? <p className="small">These are the first {found.length}; type more of the name if the venue is not among them.</p> : null}
          {venue && !found.length ? <p className="small">{venue.length < 2 ? "Type at least 2 letters." : `No venue found for “${venue}”.`}</p> : null}
          {found.length ? (
            <ActionForm action="pause.set" fixed={{ scope: "venue" }} submit="Pause this venue" variant="danger" testId="pause-venue">
              <div className="field">
                <label htmlFor="pv-target">Venue</label>
                <select id="pv-target" name="target" required defaultValue="">
                  <option value="" disabled>Pick the venue</option>
                  {found.map((v) => (
                    <option key={String(v.id)} value={String(v.id)}>
                      {String(v.name)}
                      {v.address ? `, ${String(v.address)}` : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="pv-reason">Why</label>
                <input id="pv-reason" name="reason" required minLength={3} />
              </div>
              <div className="field">
                <label htmlFor="pv-until">Until (Nairobi time, optional)</label>
                <input id="pv-until" name="until" type="datetime-local" data-type="datetime" />
              </div>
            </ActionForm>
          ) : null}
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
                <td>{inWords(AGENT, a.actor)}</td>
                <td>{show(a.action)}</td>
                <td className="mono">
                  {a.target_table ? String(a.target_table).replaceAll("_", " ") : "—"} {a.target_id ? String(a.target_id).slice(0, 8) : ""}
                </td>
                <td className="mono">{a.approval_id ? String(a.approval_id).slice(0, 8) : "—"}</td>
                <td>
                  <span className={`badge ${a.result === "done" ? "ok" : a.result === "refused" ? "warn" : "bad"}`}>{inWords(ACTION_RESULT, a.result)}</span> {a.refusal_reason ? String(a.refusal_reason).replaceAll("_", " ") : ""}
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
                    {show(p.scope)} {targetName(p)}
                  </td>
                  <td>{show(p.reason)}</td>
                  <td>
                    ended {formatTime(p.until as string)}, {d.liftedBy[String(p.id)] ? `lifted by ${who(d.liftedBy[String(p.id)])}` : "at its set end time"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}
    </>
  );
}

import { ActionForm } from "@/src/components/ActionForm.tsx";
import { sourcesOverview } from "@/src/server/data.ts";
import { requireStaff } from "@/src/server/session.ts";
import { formatTime, show } from "@/src/lib/format.ts";
import { sourceState } from "@/src/lib/sourcequality.ts";
import { brandWords } from "@/src/lib/brandWords.ts";

export const metadata = { title: "Sources" };

const TIER: Record<number, string> = { 1: "low", 2: "medium", 3: "high", 4: "highest" };

export default async function Sources() {
  const staff = await requireStaff("sources");
  const d = await sourcesOverview(staff);
  const isFounder = staff.roles.includes("founder");
  const countries = [...new Set(d.cities.map((c) => String(c.country)))];
  const switchValue = (scope: string, key: string) => d.switches.find((s) => s.scope === scope && s.key === key)?.value;
  const scopes = ["global", ...countries.map((c) => `country:${c}`), ...d.cities.map((c) => `city:${String(c.slug)}`)];
  return (
    <>
      <h1>Sources</h1>
      <p className="muted">
        Every source we read, its risk and how often people had to correct it. Anyone on the hub can stop a source; turning one back on, market switches and the kill switch are the founder&apos;s call.
      </p>
      <p className="small">
        <a href="/quality/sources" data-testid="to-source-quality">
          Data quality by source
        </a>{" "}
        shows each source&apos;s last data received, freshness and coverage by area.
      </p>

      <h2>Review text and vendor data, per market</h2>
      <p className="small muted">
        When review text is off, the app keeps only the rating, the count and the date range; excerpts stop being served within a minute. The most specific setting wins (city, then country, then global).
      </p>
      <table data-testid="switches">
        <thead>
          <tr>
            <th>Market</th>
            <th>Vendor review text</th>
            <th>Vendor sources</th>
            {isFounder ? <th>Change (founder)</th> : null}
          </tr>
        </thead>
        <tbody>
          {scopes.map((scope) => {
            const rt = switchValue(scope, "vendor_review_text");
            const vs = switchValue(scope, "vendor_sources");
            const badge = (v: unknown) => (v === undefined ? <span className="muted">inherits</span> : <span className={`badge ${v === true ? "warn" : "ok"}`}>{v === true ? "on" : "off"}</span>);
            return (
              <tr key={scope}>
                <td>{scope}</td>
                <td>{badge(rt)}</td>
                <td>{badge(vs)}</td>
                {isFounder ? (
                  <td>
                    <ActionForm action="switch.set" fixed={{ scope }} submit="Set" variant="plain" inline>
                      <div className="field">
                        <select name="key" aria-label="Switch" defaultValue="vendor_review_text">
                          <option value="vendor_review_text">Review text</option>
                          <option value="vendor_sources">Vendor sources</option>
                        </select>
                      </div>
                      <div className="field">
                        <select name="on" data-type="bool" aria-label="On or off" defaultValue="false">
                          <option value="false">Off</option>
                          <option value="true">On</option>
                        </select>
                      </div>
                      <div className="field">
                        <input name="reason" placeholder="Why (required)" aria-label="Why" required minLength={3} />
                      </div>
                    </ActionForm>
                  </td>
                ) : null}
              </tr>
            );
          })}
        </tbody>
      </table>

      <h2>Sources</h2>
      <table data-testid="sources-table">
        <thead>
          <tr>
            <th>Source</th>
            <th>Licence</th>
            <th>Risk</th>
            <th className="num">Reliability</th>
            <th className="num">Checked 30d</th>
            <th className="num">Corrected</th>
            <th className="num">Spot wrong 7d</th>
            <th>State</th>
            <th>Change</th>
          </tr>
        </thead>
        <tbody>
          {d.sources.map((s) => {
            const st = (s.stats ?? {}) as Record<string, unknown>;
            const state = sourceState(s);
            const isStaffSource = s.key === "staff";
            return (
              <tr key={String(s.id)} data-source={String(s.key)}>
                <td>
                  <strong>{brandWords(String(s.name))}</strong>
                  <div className="small muted">
                    {String(s.type)} · <code>{String(s.key)}</code> {s.url_or_handle ? `· ${String(s.url_or_handle)}` : ""}
                  </div>
                </td>
                <td>{String(s.licence_class)}</td>
                <td>
                  {show(s.risk_tier)} <span className="small muted">{TIER[Number(s.risk_tier)] ?? ""}</span>
                </td>
                <td className="num">{s.reliability === null ? "—" : Number(s.reliability).toFixed(2)}</td>
                <td className="num">{show(st.decided_30d ?? 0)}</td>
                <td className="num">{show(st.corrected_30d ?? 0)}</td>
                <td className="num">
                  {show(st.spot_wrong_7d ?? 0)} / {show(st.spot_samples_7d ?? 0)}
                </td>
                <td>
                  <span className={`badge ${state === "on" ? "ok" : state === "human-only" ? "warn" : "bad"}`}>{state}</span>
                </td>
                <td>
                  {isStaffSource ? (
                    <span className="muted small">our own checks</span>
                  ) : (
                    <ActionForm action="source.update" fixed={{ sourceId: s.id }} submit="Apply" variant="plain" inline>
                      <div className="field">
                        <select name="changes" aria-label="Change" defaultValue="" data-type="json" required>
                          <option value="" disabled>
                            Choose…
                          </option>
                          {!s.paused ? <option value='{"paused":true}'>Pause</option> : isFounder ? <option value='{"paused":false}'>Turn back on (founder)</option> : null}
                          {!s.human_only ? <option value='{"human_only":true}'>Human-only</option> : <option value='{"human_only":false}'>Reset the breaker</option>}
                          {!s.opted_out ? <option value='{"opted_out":true}'>Opted out (never read)</option> : isFounder ? <option value='{"opted_out":false}'>Undo opt-out (founder)</option> : null}
                          {[1, 2, 3, 4].filter((t) => t !== Number(s.risk_tier)).map((t) => (
                            <option key={t} value={`{"risk_tier":${t}}`}>
                              Risk tier {t}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="field">
                        <input name="reason" placeholder="Why (required)" aria-label="Why" required minLength={3} />
                      </div>
                    </ActionForm>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {isFounder ? (
        <>
          <h2>Kill switch (founder)</h2>
          <div className="panel" style={{ maxWidth: 640 }}>
            <p className="small">
              Purge removes every value, rating, excerpt and sighting from one source, hides listings with nothing else left, and writes a report. Places with other sources keep their other values. It
              cannot be undone; the source stays paused.
            </p>
            <ActionForm action="source.purge" submit="Purge this source" variant="danger" confirm="Purge every row from this source? This cannot be undone." testId="purge">
              <div className="field">
                <label htmlFor="pg-src">Source</label>
                <select id="pg-src" name="sourceId" required defaultValue="">
                  <option value="" disabled>
                    Choose a source
                  </option>
                  {d.sources
                    .filter((s) => s.key !== "staff")
                    .map((s) => (
                      <option key={String(s.id)} value={String(s.id)}>
                        {brandWords(String(s.name))} ({String(s.key)})
                      </option>
                    ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="pg-req">Takedown request ID (if one asked for this)</label>
                <input id="pg-req" name="requestId" pattern="[0-9a-fA-F-]{36}" />
              </div>
              <div className="field">
                <label htmlFor="pg-reason">Why</label>
                <input id="pg-reason" name="reason" required minLength={3} />
              </div>
            </ActionForm>
          </div>
        </>
      ) : null}

      <h2>Never read (opt-outs)</h2>
      <div className="grid2">
        <table className="small">
          <tbody>
            {d.optouts.length === 0 ? (
              <tr>
                <td className="muted">No opt-outs yet.</td>
              </tr>
            ) : (
              d.optouts.map((o) => (
                <tr key={String(o.id)}>
                  <td>
                    <code>{String(o.pattern)}</code>
                  </td>
                  <td>{String(o.scope)}</td>
                  <td>{formatTime(o.since as string)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        <div className="panel">
          <h3>Add an opt-out</h3>
          <p className="small muted">Every adapter checks this list before a fetch and again before a publish. Opt-outs are kept for ever.</p>
          <ActionForm action="optout.add" submit="Add">
            <div className="field">
              <label htmlFor="o-pat">Domain, handle, venue or link</label>
              <input id="o-pat" name="pattern" required minLength={3} />
            </div>
            <div className="field">
              <label htmlFor="o-scope">Scope</label>
              <select id="o-scope" name="scope" defaultValue="domain">
                <option value="domain">Domain</option>
                <option value="handle">Handle</option>
                <option value="venue">Venue</option>
                <option value="url">One link</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="o-req">Takedown request ID (optional)</label>
              <input id="o-req" name="requestId" pattern="[0-9a-fA-F-]{36}" />
            </div>
            <div className="field">
              <label htmlFor="o-reason">Why</label>
              <input id="o-reason" name="reason" required minLength={3} />
            </div>
          </ActionForm>
        </div>
      </div>
    </>
  );
}

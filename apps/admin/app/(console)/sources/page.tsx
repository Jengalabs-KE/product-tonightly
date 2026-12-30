import { ActionForm } from "@/src/components/ActionForm.tsx";
import { sourcesOverview } from "@/src/server/data.ts";
import { requireStaff } from "@/src/server/session.ts";
import { formatTime, show } from "@/src/lib/format.ts";
import { brandWords } from "@/src/lib/brandWords.ts";
import { sourceState } from "@/src/lib/sourcequality.ts";
import { BLOCK_SCOPE, LICENCE_CLASS, OPTOUT_SCOPE, OWN_KIND, PLATFORM, SOURCE_ACTION, SOURCE_TYPE, inWords } from "@/src/lib/words.ts";

export const metadata = { title: "Sources" };

const TIER: Record<number, string> = { 1: "low", 2: "medium", 3: "high", 4: "highest" };

export default async function Sources() {
  const staff = await requireStaff("sources");
  const d = await sourcesOverview(staff);
  const isFounder = staff.roles.includes("founder");
  const countries = [...new Set(d.cities.map((c) => String(c.country)))];
  const switchValue = (scope: string, key: string) => d.switches.find((s) => s.scope === scope && s.key === key)?.value;
  const scopes = ["global", ...countries.map((c) => `country:${c}`), ...d.cities.map((c) => `city:${String(c.slug)}`)];
  const region = new Intl.DisplayNames(["en"], { type: "region" });
  /** "global", "country:KE" and "city:nairobi" as a person says them. */
  const market = (scope: string) => {
    if (scope === "global") return "Everywhere";
    if (/^country:[A-Z]{2}$/.test(scope)) return region.of(scope.slice(8)) ?? scope.slice(8);
    const city = d.cities.find((c) => `city:${String(c.slug)}` === scope);
    return city ? String(city.name) : scope.replace(/^city:/, "");
  };
  const sourceName = (id: unknown) => brandWords(String(d.sources.find((s) => s.id === id)?.name ?? "a source no longer listed"));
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
            <th>Own review text</th>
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
                <td>{market(scope)}</td>
                <td>{badge(rt)}</td>
                <td>{badge(vs)}</td>
                <td>{badge(switchValue(scope, "own_review_text"))}</td>
                {isFounder ? (
                  <td>
                    <ActionForm action="switch.set" fixed={{ scope }} submit="Set" variant="plain" inline>
                      <div className="field">
                        <select name="key" aria-label="Switch" defaultValue="vendor_review_text">
                          <option value="vendor_review_text">Review text</option>
                          <option value="vendor_sources">Vendor sources</option>
                          <option value="own_review_text">Own review text (reason 10+ characters)</option>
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
                    {inWords(SOURCE_TYPE, s.type)}
                    {/^https?:\/\//.test(String(s.url_or_handle)) || (s.type === "social_account" && s.url_or_handle) ? ` · ${String(s.url_or_handle)}` : ""}
                  </div>
                </td>
                <td>{inWords(LICENCE_CLASS, s.licence_class)}</td>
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
                        <input name="reason" placeholder="Why (required)" aria-label="Why" required minLength={s.type === "own" ? 10 : 3} />
                      </div>
                    </ActionForm>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <h2>Founder&apos;s own data</h2>
      <p className="small muted">
        Data the founder collects himself and delivers as files. It ranks last, starts paused with every market off, and new places wait for a person. Turning a source on or changing its markets is
        the founder&apos;s call and needs a reason of 10 characters or more; each change is kept below.
      </p>
      <table data-testid="own-sources">
        <thead>
          <tr>
            <th>Source</th>
            <th>Platform</th>
            <th>Kinds</th>
            <th>Credit</th>
            <th>Markets on</th>
            <th>Onboarded</th>
            <th>State</th>
          </tr>
        </thead>
        <tbody>
          {d.own.sources.length === 0 ? (
            <tr>
              <td colSpan={7} className="muted">
                No own sources yet.
              </td>
            </tr>
          ) : (
            d.own.sources.map((o) => {
              const s = d.sources.find((x) => x.id === o.source_id);
              const markets = Object.entries((s?.market_switches ?? {}) as Record<string, boolean>)
                .filter(([, on]) => on)
                .map(([k]) => market(k));
              const state = !s ? "unknown" : s.opted_out ? "opted out" : s.paused ? "paused" : "on";
              return (
                <tr key={String(o.source_id)} data-own-source={String(s?.key ?? o.source_id)}>
                  <td>
                    <strong>{sourceName(o.source_id)}</strong>
                  </td>
                  <td>{inWords(PLATFORM, o.platform)}</td>
                  <td>{((o.kinds ?? []) as string[]).map((k) => inWords(OWN_KIND, k)).join(", ")}</td>
                  <td>{String(o.credit_label)}</td>
                  <td>{markets.length === 0 ? <span className="muted">none</span> : markets.join(", ")}</td>
                  <td>{o.onboarded ? "yes" : "no"}</td>
                  <td>
                    <span className={`badge ${state === "on" ? "warn" : "ok"}`}>{state}</span>
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>

      <div className="grid2">
        <div>
          <h3>Decisions</h3>
          <table className="small" data-testid="own-decisions">
            <tbody>
              {d.own.decisions.length === 0 ? (
                <tr>
                  <td className="muted">No decisions yet.</td>
                </tr>
              ) : (
                d.own.decisions.map((x) => (
                  <tr key={String(x.id)}>
                    <td>{formatTime(x.decided_at as string)}</td>
                    <td>{sourceName(x.source_id)}</td>
                    <td>{inWords(SOURCE_ACTION, x.action)}</td>
                    <td>{String(x.reason)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          <h3>Blocks</h3>
          <table className="small" data-testid="own-blocks">
            <tbody>
              {d.own.blocks.length === 0 ? (
                <tr>
                  <td className="muted">No blocks.</td>
                </tr>
              ) : (
                d.own.blocks.map((b) => (
                  <tr key={String(b.id)}>
                    <td>{formatTime(b.created_at as string)}</td>
                    <td>{inWords(BLOCK_SCOPE, b.scope)}</td>
                    <td>{inWords(PLATFORM, b.platform)}</td>
                    <td>{show(b.item_kind)}</td>
                    <td>
                      <code>{String(b.place_id ?? b.event_id ?? "—")}</code>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="panel">
          <h3>Take one item down</h3>
          <p className="small muted">
            Removes one place, event or trend from one own source and blocks it from coming back in a later file. Other sources keep their data. Do this within 24 hours of a request.
          </p>
          <ActionForm action="own.takedown" submit="Take down" variant="danger" confirm="Take this item off this source? It cannot come back from this source." testId="own-takedown">
            <div className="field">
              <label htmlFor="ot-src">Own source</label>
              <select id="ot-src" name="sourceId" required defaultValue="">
                <option value="" disabled>
                  Choose a source
                </option>
                {d.sources
                  .filter((s) => s.type === "own")
                  .map((s) => (
                    <option key={String(s.id)} value={String(s.id)}>
                      {brandWords(String(s.name))}
                    </option>
                  ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="ot-kind">Kind</label>
              <select id="ot-kind" name="kind" defaultValue="place">
                <option value="place">Place</option>
                <option value="event">Event</option>
                <option value="trend">Trend</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="ot-item">Place or event ID</label>
              <input id="ot-item" name="itemId" required pattern="[0-9a-fA-F\-]{36}" />
            </div>
            <div className="field">
              <label htmlFor="ot-req">Takedown request ID (if one asked for this)</label>
              <input id="ot-req" name="requestId" pattern="[0-9a-fA-F\-]{36}" />
            </div>
            <div className="field">
              <label htmlFor="ot-reason">Why</label>
              <input id="ot-reason" name="reason" required minLength={3} />
            </div>
          </ActionForm>
        </div>
      </div>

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
                        {brandWords(String(s.name))}
                      </option>
                    ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="pg-req">Takedown request ID (if one asked for this)</label>
                <input id="pg-req" name="requestId" pattern="[0-9a-fA-F\-]{36}" />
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
                  <td>{inWords(OPTOUT_SCOPE, o.scope)}</td>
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
              <input id="o-req" name="requestId" pattern="[0-9a-fA-F\-]{36}" />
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

import { ActionForm } from "@/src/components/ActionForm.tsx";
import { formatTime } from "@/src/lib/format.ts";
import {
  FRESH_LIMIT_HOURS,
  GROUP_LABEL,
  KIND_LABEL,
  ageText,
  areaColumns,
  buildSourceQuality,
  coverageCell,
  coverageUnit,
  limitText,
  pickCity,
  type SourceQualityRow,
} from "@/src/lib/sourcequality.ts";
import { qualityOverview, sourceQualityOverview } from "@/src/server/data.ts";
import { requireStaff } from "@/src/server/session.ts";

export const metadata = { title: "Data quality by source" };

const BADGE: Record<string, string> = {
  "not set up yet": "",
  "opted out": "bad",
  paused: "bad",
  "human-only": "warn",
  on: "ok",
  never: "warn",
  "no time recorded": "warn",
  fresh: "ok",
  stale: "bad",
  "no limit": "",
};

/** The existing source.update form (B21): anyone on the hub may pause, only the founder turns a source back on. */
function Switch({ r, isFounder }: { r: SourceQualityRow; isFounder: boolean }) {
  if (r.sourceId === null) return <span className="muted small">no row yet, so no switch</span>;
  if (!r.hasSwitch) return <span className="muted small">our own checks</span>;
  if (r.optedOut) return <span className="muted small">opted out: change it on the Sources page</span>;
  if (r.paused && !isFounder) return <span className="muted small">paused: only the founder turns it back on</span>;
  return (
    <ActionForm action="source.update" fixed={{ sourceId: r.sourceId }} submit="Apply" variant="plain" inline>
      <div className="field">
        <select name="changes" aria-label={`Switch for ${r.label}`} defaultValue="" data-type="json" required>
          <option value="" disabled>
            Choose…
          </option>
          {r.paused ? <option value='{"paused":false}'>Turn back on (founder)</option> : <option value='{"paused":true}'>Pause (its data stops showing)</option>}
        </select>
      </div>
      <div className="field">
        <input name="reason" placeholder="Why (required)" aria-label="Why" required minLength={3} />
      </div>
    </ActionForm>
  );
}

function FreshnessCell({ r }: { r: SourceQualityRow }) {
  const f = r.freshness;
  const text =
    f.status === "stale"
      ? `stale: ${ageText(f.ageHours)} old, limit ${limitText(f.limitHours)}`
      : f.status === "fresh"
        ? `fresh: ${ageText(f.ageHours)} old, limit ${limitText(f.limitHours)}`
        : f.status === "never"
          ? `never: nothing stored yet${f.limitHours !== null ? `, limit ${limitText(f.limitHours)}` : ""}`
          : f.status === "no time recorded"
            ? "rows are stored, but none says when it was fetched, so its age is not known"
          : f.status === "paused" || f.status === "opted out"
            ? `${f.status}: not judged`
            : f.status === "no limit"
              ? "no job limit set for this source"
              : "—";
  return (
    <>
      <span className={`badge ${BADGE[f.status] ?? ""}`} data-freshness={f.status}>
        {f.status}
      </span>
      <div className="small muted">{text}</div>
    </>
  );
}

function SourceTable({ rows, isFounder, testId }: { rows: SourceQualityRow[]; isFounder: boolean; testId: string }) {
  return (
    <div className="table-scroll">
      <table data-testid={testId}>
        <thead>
          <tr>
            <th>Source</th>
            <th>State</th>
            <th>Last data received</th>
            <th>Last run recorded</th>
            <th>Freshness</th>
            <th className="num">Rows stored (all tables)</th>
            <th>Switch</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} data-source={r.key} data-state={r.state}>
              <td>
                <strong>{r.label}</strong>
                <div className="small muted">
                  <code>{r.key}</code>
                  {r.group ? ` · ${GROUP_LABEL[r.group]}` : ""}
                  {r.kind ? ` · gives ${KIND_LABEL[r.kind]}` : ""}
                </div>
              </td>
              <td>
                <span className={`badge ${BADGE[r.state] ?? ""}`}>{r.state}</span>
              </td>
              <td data-cell="last-data">
                {r.sourceId === null ? (
                  <span className="muted">—</span>
                ) : r.lastDataAt ? (
                  <>
                    {formatTime(r.lastDataAt)}
                    <div className="small muted">{ageText(r.freshness.ageHours)} ago</div>
                  </>
                ) : (
                  <span className="muted">{r.storedRows > 0 ? "no time recorded" : "never"}</span>
                )}
              </td>
              <td data-cell="last-run">
                {r.lastRunStartedAt ? (
                  <>
                    {formatTime(r.lastRunStartedAt)}
                    <div className="small muted">{r.lastRunFinishedAt ? `finished ${formatTime(r.lastRunFinishedAt)}` : "not finished"}</div>
                  </>
                ) : (
                  <span className="muted">none recorded</span>
                )}
              </td>
              <td>{r.sourceId === null ? <span className="muted">not set up yet</span> : <FreshnessCell r={r} />}</td>
              <td className="num">{r.sourceId === null ? "—" : r.storedRows.toLocaleString("en-KE")}</td>
              <td>
                <Switch r={r} isFounder={isFounder} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AreaTable({ rows, columns, testId }: { rows: SourceQualityRow[]; columns: { areaKey: string; areaName: string }[]; testId: string }) {
  return (
    <div className="table-scroll">
      <table data-testid={testId}>
        <thead>
          <tr>
            <th>Source</th>
            {columns.map((c) => (
              <th key={c.areaKey} className="num">
                {c.areaName}
              </th>
            ))}
            <th className="num">All areas</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} data-source={r.key}>
              <td>
                {r.label}
                <div className="small muted">{coverageUnit(r.kind)}</div>
              </td>
              {r.sourceId === null ? (
                <td colSpan={columns.length + 1} className="muted">
                  not set up yet
                </td>
              ) : (
                <>
                  {r.areas.map((a) => (
                    <td key={a.areaKey} className="num" data-area={a.areaKey}>
                      {coverageCell(a.count)}
                    </td>
                  ))}
                  <td className="num">{coverageCell(r.areaTotal)}</td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function QualityBySource({ searchParams }: { searchParams?: Promise<Record<string, string | undefined>> }) {
  const staff = await requireStaff("quality");
  const sp = (await searchParams) ?? {};
  const [overview, sq] = await Promise.all([qualityOverview(staff), sourceQualityOverview(staff)]);
  const isFounder = staff.roles.includes("founder");
  const city = pickCity(overview.cities, overview.coverage, sp.city);
  const cityId = city ? String(city.id) : null;
  const withRows = new Set(overview.coverage.map((r) => String(r.city_id)));
  const columns = areaColumns(overview.coverage, cityId);
  const { known, other } = buildSourceQuality({
    sources: sq.sources,
    areaRows: overview.coverage,
    placesBySource: overview.sources,
    activityBySource: sq.areas,
    cityId,
    now: new Date(),
  });

  const setUp = known.filter((r) => r.sourceId !== null);
  // Stale and never are counted for the 2.14 sources, which have a job and a limit; switched off for every source.
  const stale = known.filter((r) => r.freshness.status === "stale").length;
  const never = known.filter((r) => r.freshness.status === "never").length;
  const switchedOff = [...known, ...other].filter((r) => r.state === "paused" || r.state === "opted out").length;

  return (
    <>
      <h1>Data quality by source</h1>
      <p className="muted">
        Each source with its switch, the last data it gave us, how fresh that is, and what it covers in each area. The{" "}
        <a href="/quality" data-testid="to-area-quality">
          by-area page
        </a>{" "}
        has coverage, freshness and the hand check by area.
      </p>
      {overview.cities.filter((c) => withRows.has(String(c.id))).length > 1 ? (
        <p className="small">
          City:{" "}
          {overview.cities
            .filter((c) => withRows.has(String(c.id)))
            .map((c) => (
              <a key={String(c.id)} href={`/quality/sources?city=${String(c.slug)}`} aria-current={c.id === city?.id ? "page" : undefined}>
                {String(c.name)}{" "}
              </a>
            ))}
        </p>
      ) : null}

      <div className="tiles">
        <div className="tile">
          <div className="n">
            {setUp.length} of {known.length}
          </div>
          <div className="l">Scraper and feed sources set up</div>
        </div>
        <div className={`tile ${stale ? "alert" : ""}`}>
          <div className="n">{stale}</div>
          <div className="l">Scraper and feed sources stale</div>
        </div>
        <div className="tile">
          <div className="n">{never}</div>
          <div className="l">Set up, on, and never stored anything</div>
        </div>
        <div className="tile">
          <div className="n">{switchedOff}</div>
          <div className="l">Paused or opted out</div>
        </div>
      </div>

      <h2>Scraper and feed sources</h2>
      <p className="small muted">
        Stale means the newest stored row is older than the source&rsquo;s limit: places {limitText(FRESH_LIMIT_HOURS.places)}, events {limitText(FRESH_LIMIT_HOURS.events)}, trend counts{" "}
        {limitText(FRESH_LIMIT_HOURS.trends)}. A paused or opted-out source is shown as paused, not stale. &ldquo;Last data received&rdquo; is the newest row the source stored in the
        database; &ldquo;last run recorded&rdquo; is what a job wrote to the run table, and stays &ldquo;none recorded&rdquo; for a job that does not write one.
      </p>
      <SourceTable rows={known} isFounder={isFounder} testId="source-quality" />

      <h2>Other sources</h2>
      <p className="small muted">Open datasets, partner and venue feeds and our own checks. They run no job on the 2.12 schedule, so no stale limit is set.</p>
      {other.length === 0 ? <p data-testid="source-quality-other-none">No other sources.</p> : <SourceTable rows={other} isFounder={isFounder} testId="source-quality-other" />}

      <h2>Coverage by area</h2>
      {columns.length === 0 ? (
        <p data-testid="source-quality-no-areas">No areas yet. Areas come from the launch-area shapes (B11).</p>
      ) : (
        <>
          <p className="small muted">
            What each source gave in each area{city ? ` of ${String(city.name)}` : ""}: live places for a places source, live events for an events source, and items with trend counts in
            the last 7 days for a trends source. A place or event with several sources counts under each. &ldquo;none&rdquo; means zero.
          </p>
          <AreaTable rows={[...known, ...other]} columns={columns} testId="source-quality-areas" />
        </>
      )}
      <p className="small muted">
        The switch is the same as on the <a href="/sources">Sources page</a>: a paused source stops being served and takes no new rows. Turning it back on is the founder&rsquo;s call. Purge is
        a separate founder action there.
      </p>
    </>
  );
}

import { STALE_LIMITS } from "@tonightly/contracts";
import { ActionForm } from "@/src/components/ActionForm.tsx";
import { formatTime } from "@/src/lib/format.ts";
import { PASS_MARK, SAMPLE_SIZE, allocate, describeTally, shareOf, tallyByArea, type Tally } from "@/src/lib/handcheck.ts";
import { pickCity } from "@/src/lib/sourcequality.ts";
import { handCheck, qualityOverview } from "@/src/server/data.ts";
import { requireStaff } from "@/src/server/session.ts";

export const metadata = { title: "Data quality" };

type Row = Record<string, unknown>;
const n = (v: unknown) => Number(v ?? 0) || 0;
const count = (v: unknown) => n(v).toLocaleString("en-KE");

const SOURCE_LABELS: Record<string, string> = {
  overture: "Overture",
  osm: "OpenStreetMap",
  fsq: "Foursquare",
  google: "Google place ID",
  venue_claim: "Venue claims",
  venue: "Venue",
  partner: "Partner feeds",
  user: "Our users",
  staff: "Our checks",
};

function yesNo(v: unknown): string {
  return v === true ? "yes" : v === false ? "no" : "—";
}

function rateCell(t: Tally): string {
  if (t.total === 0) return "none drawn";
  if (t.checked === 0) return "none checked";
  return `${Math.round((t.rate ?? 0) * 100)}%`;
}

function markCell(t: Tally): string {
  if (t.total === 0) return "—";
  if (t.provisional) return "provisional";
  return t.meetsMark ? "pass" : "below";
}

export default async function Quality({ searchParams }: { searchParams?: Promise<Record<string, string | undefined>> }) {
  const staff = await requireStaff("quality");
  const sp = (await searchParams) ?? {};
  const [overview, hc] = await Promise.all([qualityOverview(staff), handCheck(staff, sp.run)]);
  const { cities } = overview;

  // One city at a time: ?city=<slug>, else Nairobi, else the first city with area rows.
  const withRows = new Set(overview.coverage.map((r) => String(r.city_id)));
  const city = pickCity(cities, overview.coverage, sp.city);
  const cityId = city ? String(city.id) : null;
  const coverage = overview.coverage.filter((r) => String(r.city_id) === cityId);
  const categories = overview.categories.filter((r) => String(r.city_id) === cityId);
  const sources = overview.sources.filter((r) => String(r.city_id) === cityId);

  const tot = coverage.reduce<{ live: number; going: number; hours: number; photos: number; events: number; aged: number }>(
    (a, r) => ({
      live: a.live + n(r.live_places),
      going: a.going + n(r.going_out),
      hours: a.hours + n(r.with_hours),
      photos: a.photos + n(r.with_photos),
      events: a.events + n(r.events_next_14d),
      aged: a.aged + n(r.events_past_start) + n(r.takes_over_90d) + n(r.photos_over_90d),
    }),
    { live: 0, going: 0, hours: 0, photos: 0, events: 0, aged: 0 },
  );

  // Categories: the going-out ten in order, then "Everyday" apart.
  const catList = [...new Map(categories.map((c) => [String(c.category), c])).values()].sort((a, b) => n(a.category_order) - n(b.category_order));
  const goingCats = catList.filter((c) => !c.everyday);
  const catCount = (area: string, cat: string) => categories.find((c) => c.area_key === area && c.category === cat)?.live_places;
  const sourceKeys = [...new Set(sources.map((s) => String(s.source)))].sort();
  const sourceCount = (area: string, src: string) => sources.find((s) => s.area_key === area && s.source === src)?.live_places;

  // The next draw, as the database will share it out.
  const preview = allocate(coverage.map((r) => ({ areaKey: String(r.area_key), areaName: String(r.area_name), available: n(r.drawable) })), SAMPLE_SIZE);

  // The chosen run (latest by default) and its tallies.
  const items = hc.items.map((i) => ({
    id: String(i.id),
    place_id: String(i.place_id),
    position: n(i.position),
    founder_pick: i.founder_pick === true,
    passed: (i.passed ?? null) as boolean | null,
    checked_at: (i.checked_at ?? null) as string | null,
    areaKey: String(i.area_key),
    areaName: String(i.area_name),
    areaOrder: n(i.area_order),
    is_open: (i.is_open ?? null) as boolean | null,
    right_spot: (i.right_spot ?? null) as boolean | null,
    right_category: (i.right_category ?? null) as boolean | null,
    hours_right: (i.hours_right ?? null) as boolean | null,
  }));
  const t = tallyByArea(items, PASS_MARK);
  const founderT = tallyByArea(items.filter((i) => i.founder_pick === true), PASS_MARK).overall;
  const run = hc.run;
  const runShares = Array.isArray(run?.shares) ? (run.shares as Row[]) : [];
  const runShortAreas = runShares.filter((s) => n(s.quota) < Math.floor(n(run?.target) / Math.max(1, runShares.length))).map((s) => String(s.area_name));
  const isFounder = staff.roles.includes("founder");

  return (
    <>
      <h1>Data quality</h1>
      <p className="muted">
        Coverage, freshness and the hand check by area: the nine launch areas and the rest of the city box. In the app, a place last checked more than {STALE_LIMITS.placeMs / 86_400_000} days
        ago is said to be old: its hours and prices may have changed.
      </p>
      <p className="small">
        <a href="/quality/sources" data-testid="to-source-quality">
          Data quality by source
        </a>{" "}
        shows each source&rsquo;s switch, last data received, freshness and coverage by area.
      </p>
      {cities.filter((c) => withRows.has(String(c.id))).length > 1 ? (
        <p className="small">
          City:{" "}
          {cities
            .filter((c) => withRows.has(String(c.id)))
            .map((c) => (
              <a key={String(c.id)} href={`/quality?city=${String(c.slug)}`} aria-current={c.id === city?.id ? "page" : undefined}>
                {String(c.name)}{" "}
              </a>
            ))}
        </p>
      ) : null}
      {coverage.length === 0 ? <p data-testid="quality-empty">No areas yet. Areas come from the launch-area shapes (B11).</p> : null}
      <div className="tiles">
        <div className="tile">
          <div className="n">{tot.live.toLocaleString("en-KE")}</div>
          <div className="l">Live places ({tot.going.toLocaleString("en-KE")} going out)</div>
        </div>
        <div className="tile">
          <div className="n">{shareOf(tot.hours, tot.live)}</div>
          <div className="l">With opening hours</div>
        </div>
        <div className="tile">
          <div className="n">{shareOf(tot.photos, tot.live)}</div>
          <div className="l">With a photo</div>
        </div>
        <div className="tile">
          <div className="n">{tot.events.toLocaleString("en-KE")}</div>
          <div className="l">Events in the next 14 days</div>
        </div>
        <div className={`tile ${tot.aged ? "alert" : ""}`}>
          <div className="n">{tot.aged.toLocaleString("en-KE")}</div>
          <div className="l">Items past their maximum age</div>
        </div>
      </div>

      <h2>Coverage by area</h2>
      <div className="table-scroll">
        <table data-testid="quality-table">
          <thead>
            <tr>
              <th>Area</th>
              <th className="num">Live</th>
              <th className="num">Going out</th>
              <th className="num">Everyday</th>
              <th className="num">Hours</th>
              <th className="num">Phone or website</th>
              <th className="num">Photos</th>
              <th className="num">Categories (of {goingCats.length || 10})</th>
              <th className="num">Events next 14 days</th>
              <th className="num">Checked 90d</th>
              <th className="num">Stale 60d</th>
              <th className="num">Status unknown</th>
              <th className="num">Events not re-checked</th>
            </tr>
          </thead>
          <tbody>
            {coverage.map((r) => (
              <tr key={String(r.area_key)} data-area={String(r.area_key)}>
                <td>{String(r.area_name)}</td>
                <td className="num">{n(r.live_places) ? count(r.live_places) : "none"}</td>
                <td className="num">{count(r.going_out)}</td>
                <td className="num">{count(r.everyday)}</td>
                <td className="num">{shareOf(r.with_hours, r.live_places)}</td>
                <td className="num">{shareOf(r.with_contact, r.live_places)}</td>
                <td className="num">{shareOf(r.with_photos, r.live_places)}</td>
                <td className="num">{count(r.going_out_categories)}</td>
                <td className="num">{count(r.events_next_14d)}</td>
                <td className="num">{shareOf(r.checked_90d, r.live_places)}</td>
                <td className="num">{count(r.stale_60d)}</td>
                <td className="num">{count(r.status_unverified)}</td>
                <td className="num">{count(r.events_not_rechecked)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>Past their maximum age</h2>
      <p className="small muted">Events drop from lists at their start time; Takes and photos are past their age after 90 days (a Take counts from its last edit).</p>
      <div className="table-scroll">
        <table data-testid="quality-aged">
          <thead>
            <tr>
              <th>Area</th>
              <th className="num">Events started, still live</th>
              <th className="num">Takes over 90 days</th>
              <th className="num">Photos over 90 days</th>
            </tr>
          </thead>
          <tbody>
            {coverage.map((r) => (
              <tr key={String(r.area_key)}>
                <td>{String(r.area_name)}</td>
                <td className="num">{count(r.events_past_start)}</td>
                <td className="num">{count(r.takes_over_90d)}</td>
                <td className="num">{count(r.photos_over_90d)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>Live places by category</h2>
      <div className="table-scroll">
        <table data-testid="quality-categories">
          <thead>
            <tr>
              <th>Area</th>
              {goingCats.map((c) => (
                <th key={String(c.category)} className="num">
                  {String(c.category_name)}
                </th>
              ))}
              <th className="num everyday">Everyday (not going out)</th>
            </tr>
          </thead>
          <tbody>
            {coverage.map((r) => (
              <tr key={String(r.area_key)}>
                <td>{String(r.area_name)}</td>
                {goingCats.map((c) => (
                  <td key={String(c.category)} className="num">
                    {count(catCount(String(r.area_key), String(c.category)))}
                  </td>
                ))}
                <td className="num everyday">{count(r.everyday)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>Live places by source</h2>
      <p className="small muted">A place with several sources counts under each. A source with no places in this city does not show.</p>
      {sourceKeys.length === 0 ? (
        <p data-testid="quality-sources-none">No source has a place here yet.</p>
      ) : (
        <div className="table-scroll">
          <table data-testid="quality-sources">
            <thead>
              <tr>
                <th>Area</th>
                {sourceKeys.map((s) => (
                  <th key={s} className="num">
                    {SOURCE_LABELS[s] ?? s}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {coverage.map((r) => (
                <tr key={String(r.area_key)}>
                  <td>{String(r.area_name)}</td>
                  {sourceKeys.map((s) => (
                    <td key={s} className="num">
                      {count(sourceCount(String(r.area_key), s))}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 id="hand-check">The 100-place hand check</h2>
      <p className="muted">
        A place passes only when all four answers are yes: it is open, in the right spot, in the right category, and its hours are right. The mark is 9 in 10, per area and
        overall. The founder checks one in five, marked &ldquo;Founder&rdquo;.
      </p>

      <section data-testid="hand-check-draw">
        <p className="small">
          A new draw takes {preview.drawn} live going-out places
          {preview.short ? ` (fewer than ${preview.target}: there are only ${preview.drawn} in all)` : ""}, about {preview.equalShare} per area.
          {preview.shortAreas.length
            ? ` Too few in ${preview.shortAreas.join(", ")}${preview.shortAreas.length < coverage.length ? ": their share goes to the other areas." : ": that is every area, so there is no other to take their share."}`
            : ""}{" "}
          Earlier draws and their answers are kept.
        </p>
        <ActionForm
          action="handCheck.draw"
          fixed={{ ...(cityId ? { cityId } : {}), size: SAMPLE_SIZE }}
          submit={`Draw ${SAMPLE_SIZE} places`}
          variant="plain"
          confirm="Draw a new hand-check sample? Earlier runs are kept."
          testId="hand-check-draw-form"
        />
      </section>

      {hc.runs.length > 1 ? (
        <p className="small">
          Earlier runs:{" "}
          {hc.runs.map((r) => (
            <a key={String(r.id)} href={`/quality?run=${String(r.id)}#hand-check`} aria-current={r.id === run?.id ? "page" : undefined}>
              {formatTime(String(r.drawn_at))}{" "}
            </a>
          ))}
        </p>
      ) : null}

      {!run ? (
        <p data-testid="hand-check-none">No hand check drawn yet.</p>
      ) : (
        <section data-testid="hand-check-run">
          <p data-testid="hand-check-overall">
            <strong>Overall: {describeTally(t.overall)}.</strong> Drawn {formatTime(String(run.drawn_at))}: {count(run.drawn)} of {count(run.target)} places
            {n(run.drawn) < n(run.target) ? ` (fewer than ${count(run.target)}: that was every live going-out place)` : ""}. Founder&rsquo;s share: {describeTally(founderT)}.
            {runShortAreas.length
              ? ` Short areas at the draw: ${runShortAreas.join(", ")}${runShortAreas.length < runShares.length ? "; their share went to the others." : "; that was every area."}`
              : ""}
          </p>
          <div className="table-scroll">
            <table data-testid="hand-check-areas">
              <thead>
                <tr>
                  <th>Area</th>
                  <th className="num">Drawn</th>
                  <th className="num">Checked</th>
                  <th className="num">Pass</th>
                  <th className="num">Pass rate</th>
                  <th>9 in 10</th>
                </tr>
              </thead>
              <tbody>
                {t.areas.map((a) => (
                  <tr key={a.areaKey} data-area={a.areaKey}>
                    <td>{a.areaName}</td>
                    <td className="num">{a.total}</td>
                    <td className="num">{a.checked}</td>
                    <td className="num">{a.passed}</td>
                    <td className="num">{rateCell(a)}</td>
                    <td>{markCell(a)}</td>
                  </tr>
                ))}
                <tr data-area="overall">
                  <th>All areas</th>
                  <th className="num">{t.overall.total}</th>
                  <th className="num">{t.overall.checked}</th>
                  <th className="num">{t.overall.passed}</th>
                  <th className="num">{rateCell(t.overall)}</th>
                  <th>{markCell(t.overall)}</th>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="table-scroll">
            <table data-testid="hand-check-places">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Place</th>
                  <th>Area</th>
                  <th>Who</th>
                  <th>Open</th>
                  <th>Right spot</th>
                  <th>Right category</th>
                  <th>Hours right</th>
                  <th>Result</th>
                  <th>Record</th>
                </tr>
              </thead>
              <tbody>
                {items.map((i) => {
                  const place = hc.places[String(i.place_id)];
                  const passed = i.passed === true ? "pass" : i.passed === false ? "fail" : "unchecked";
                  return (
                    <tr key={String(i.id)} data-item={String(i.id)}>
                      <td className="num">{n(i.position)}</td>
                      <td>
                        <a href={`/places/${String(i.place_id)}`}>{place ? String(place.name) : String(i.place_id)}</a>
                        {place?.category ? <span className="small muted"> · {String(place.category)}</span> : null}
                        {place?.address ? <div className="small muted">{String(place.address)}</div> : null}
                      </td>
                      <td>{i.areaName}</td>
                      <td>{i.founder_pick ? <strong>Founder</strong> : "Staff"}</td>
                      <td>{yesNo(i.is_open)}</td>
                      <td>{yesNo(i.right_spot)}</td>
                      <td>{yesNo(i.right_category)}</td>
                      <td>{yesNo(i.hours_right)}</td>
                      <td data-result={passed}>{passed}</td>
                      <td>
                        {i.founder_pick && !isFounder ? (
                          <span className="small muted">The founder checks this one.</span>
                        ) : (
                        <ActionForm action="handCheck.record" fixed={{ itemId: String(i.id) }} submit={i.checked_at ? "Correct" : "Record"} variant="plain" inline>
                          {(
                            [
                              ["isOpen", "Open"],
                              ["rightSpot", "Spot"],
                              ["rightCategory", "Category"],
                              ["hoursRight", "Hours"],
                            ] as const
                          ).map(([name, label]) => (
                            <label key={name} className="small">
                              {label}{" "}
                              <select name={name} data-type="bool" defaultValue="" required>
                                <option value="">—</option>
                                <option value="yes">yes</option>
                                <option value="no">no</option>
                              </select>{" "}
                            </label>
                          ))}
                          <input name="note" placeholder="Note (optional)" maxLength={500} />
                        </ActionForm>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <p className="small muted">
        Areas: the nine launch areas are drafts until the founder checks them on the map (B11; ward shapes CC BY 4.0, Omare &amp; Omare via geoBoundaries). Places in other wards,
        or with no area inside the city box, count under &ldquo;Rest of the box&rdquo;.
      </p>
    </>
  );
}

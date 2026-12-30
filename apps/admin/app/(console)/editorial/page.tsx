import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/src/server/session.ts";
import { formatDay } from "@/src/lib/format.ts";
import { EditorialForm } from "@/src/editorial/EditorialForm.tsx";
import { canUseEditorial } from "@/src/editorial/contract.ts";
import { areaList, cityTimeZone, picksFor, placesByIds, searchPlaces, type PlaceRow } from "@/src/editorial/data.ts";
import {
  MAX_PICKS,
  MIN_PICKS,
  REASON_MAX,
  REASON_MIN,
  RECHECK_DAYS,
  TIME_ZONE,
  monthState,
  placeProblems,
  workableMonths,
} from "@/src/editorial/rules.ts";

export const metadata = { title: "Editorial picks" };

const DAY_MS = 86_400_000;
const UUID_RE = /^[0-9a-f-]{36}$/i;

function monthLabel(month: string): string {
  return new Date(`${month}T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}

function checkedLabel(p: PlaceRow, now: Date): string {
  if (!p.last_verified) return "never checked";
  const days = Math.floor((now.getTime() - new Date(p.last_verified).getTime()) / DAY_MS);
  return `${formatDay(p.last_verified)} (${days === 0 ? "today" : `${days} day${days === 1 ? "" : "s"} ago`})`;
}

export default async function EditorialPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const staff = await requireStaff();
  if (!canUseEditorial(staff.roles)) notFound();
  const sp = await searchParams;
  const now = new Date();
  const areas = await areaList(staff);
  const area = areas.find((a) => a.id === sp.area && UUID_RE.test(sp.area ?? "")) ?? null;
  const tz = (area ? await cityTimeZone(staff, area.city_id) : null) ?? TIME_ZONE;
  const months = workableMonths(now, tz);
  const month = sp.month && months.includes(sp.month) ? sp.month : months[0]!;
  const q = (sp.q ?? "").slice(0, 60);

  const picks = area ? await picksFor(staff, area.id, month) : [];
  const places = await placesByIds(staff, picks.map((p) => p.place_id));
  const byId = new Map(places.map((p) => [p.id, p]));
  const state = area ? monthState(picks.map((p) => ({ published: p.published, place: byId.get(p.place_id) ?? null })), area.id, month, now, tz) : null;
  const full = picks.length >= MAX_PICKS;
  // A live month keeps showing a pick that has since closed or gone stale: said at the top, not only in its row.
  const amiss = state?.published
    ? picks.map((pick) => {
        const place = byId.get(pick.place_id);
        const problems = place ? placeProblems(place, area!.id, now) : ["it is no longer in the app"];
        return problems.length ? `${place?.name ?? `pick ${pick.position}`}: ${problems.join("; ")}` : null;
      }).filter((x) => x !== null)
    : [];
  const candidates = area && !full ? await searchPlaces(staff, { areaId: area.id, q, exclude: picks.map((p) => p.place_id) }) : [];

  return (
    <>
      <div className="spread">
        <h1>Editorial picks</h1>
      </div>
      <p className="muted small">
        {MIN_PICKS} to {MAX_PICKS} hand-picked places per area each month, each with a reason the app shows under the place. There is no paid slot.
        The month turns at midnight {tz} time. Method: docs/product/24-editorial-lane.md. Every change is in the activity log.
      </p>

      <form className="inline-form" style={{ margin: "8px 0" }} data-testid="choose">
        <div className="field">
          <label htmlFor="area">Area</label>
          <select id="area" name="area" defaultValue={area?.id ?? ""}>
            <option value="">Choose an area</option>
            {areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="month">Month</label>
          <select id="month" name="month" defaultValue={month}>
            {months.map((m) => (
              <option key={m} value={m}>
                {monthLabel(m)}
              </option>
            ))}
          </select>
        </div>
        <button type="submit">Show</button>
      </form>

      {!area || !state ? (
        <p className="muted" data-testid="no-area">
          Choose an area and a month to see its picks.
        </p>
      ) : (
        <>
          <div className="spread">
            <h2>
              {area.name}, {monthLabel(month)}
            </h2>
            <span data-testid="count" className={state.count >= MIN_PICKS && state.count <= MAX_PICKS ? "badge ok" : "badge warn"}>
              {state.count} of {MIN_PICKS}–{MAX_PICKS} picks
            </span>
          </div>

          <div className="panel" aria-label="Publish" data-testid="publish-panel">
            {state.published ? (
              <>
                <strong>This month is live in the app.</strong>
                {amiss.length > 0 ? (
                  <div className="msg bad" role="alert" data-testid="picks-amiss">
                    {amiss.length === 1 ? "One pick needs" : `${amiss.length} picks need`} a look: {amiss.join(". ")}.
                  </div>
                ) : null}
                {state.warning ? (
                  <div className="msg bad" role="alert" data-testid="below-minimum">
                    {state.warning}
                  </div>
                ) : null}
                <EditorialForm action="editorial.unpublish" fixed={{ areaId: area.id, month }} submit="Unpublish" variant="danger" inline testId="unpublish">
                  <div className="field">
                    <label htmlFor="unpublish-why">Why</label>
                    <input id="unpublish-why" name="why" required minLength={3} maxLength={500} placeholder="Why it comes down" />
                  </div>
                </EditorialForm>
              </>
            ) : (
              <>
                <strong>{state.canPublish ? "Ready to publish." : "Not ready to publish."}</strong>
                {state.blockers.length > 0 ? (
                  <ul data-testid="blockers" className="small">
                    {state.blockers.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                ) : null}
                <EditorialForm action="editorial.publish" fixed={{ areaId: area.id, month }} submit="Publish" disabled={!state.canPublish} testId="publish" />
              </>
            )}
          </div>

          <table data-testid="picks">
            <thead>
              <tr>
                <th>#</th>
                <th>Place</th>
                <th>Reason</th>
                <th>Now</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {picks.length === 0 ? (
                <tr>
                  <td colSpan={5} className="muted">
                    No picks yet. Add checked places below.
                  </td>
                </tr>
              ) : (
                picks.map((pick) => {
                  const place = byId.get(pick.place_id);
                  const problems = place ? placeProblems(place, area.id, now) : ["it is no longer in the app"];
                  return (
                    <tr key={pick.id} data-testid="pick" data-place={pick.place_id}>
                      <td className="num">{pick.position}</td>
                      <td>
                        {place ? <Link href={`/places/${place.id}`}>{place.name}</Link> : <span className="muted">(gone)</span>}{" "}
                        <span className="muted small">{place ? checkedLabel(place, now) : ""}</span>
                      </td>
                      <td>
                        <EditorialForm action="editorial.edit" fixed={{ pickId: pick.id }} submit="Save" variant="plain" inline>
                          <input name="reason" defaultValue={pick.reason} required minLength={REASON_MIN} maxLength={REASON_MAX} aria-label="Reason" />
                        </EditorialForm>
                      </td>
                      <td>{problems.length === 0 ? <span className="badge ok">ok</span> : <span className="badge bad" title={problems.join("; ")}>{problems[0]}</span>}</td>
                      <td>
                        <EditorialForm
                          action="editorial.remove"
                          fixed={{ pickId: pick.id }}
                          submit="Remove"
                          variant="danger"
                          inline
                          testId="remove"
                          confirm={
                            pick.published && picks.length - 1 < MIN_PICKS
                              ? `This month is live. Removing leaves ${picks.length - 1} picks, below ${MIN_PICKS}. The rest keep showing. Remove it?`
                              : undefined
                          }
                        >
                          <input name="why" required minLength={3} maxLength={500} placeholder="Why it leaves" aria-label="Why it leaves" />
                        </EditorialForm>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>

          <h2>Add a place</h2>
          {full ? (
            <p className="muted" data-testid="full">
              This month is full ({MAX_PICKS} picks). Remove one to add another.
            </p>
          ) : (
            <>
              <form className="inline-form" style={{ margin: "8px 0" }}>
                <input type="hidden" name="area" value={area.id} />
                <input type="hidden" name="month" value={month} />
                <div className="field">
                  <label htmlFor="q">Search by name</label>
                  <input id="q" name="q" defaultValue={q} placeholder="Leave empty for the most recently checked" />
                </div>
                <button type="submit">Search</button>
              </form>
              <table data-testid="candidates">
                <thead>
                  <tr>
                    <th>Place</th>
                    <th>Last checked</th>
                    <th>Add with a reason</th>
                  </tr>
                </thead>
                <tbody>
                  {candidates.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="muted">
                        No live places in {area.name}
                        {q ? ` for “${q}”` : ""}.
                      </td>
                    </tr>
                  ) : (
                    candidates.map((c) => {
                      const problems = placeProblems(c, area.id, now);
                      return (
                        <tr key={c.id} data-testid="candidate" data-place={c.id} data-eligible={problems.length === 0 ? "1" : "0"}>
                          <td>
                            <Link href={`/places/${c.id}`}>{c.name}</Link> <span className="muted small">{c.locality ?? ""}</span>
                          </td>
                          <td>{checkedLabel(c, now)}</td>
                          <td>
                            {problems.length > 0 ? (
                              <span className="small" data-testid="refusal">
                                Not yet: {problems.join("; ")}.
                              </span>
                            ) : (
                              <EditorialForm action="editorial.add" fixed={{ areaId: area.id, month, placeId: c.id }} submit="Add" inline testId="add">
                                <input
                                  name="reason"
                                  required
                                  minLength={REASON_MIN}
                                  maxLength={REASON_MAX}
                                  placeholder={`Why this month (${REASON_MIN}–${REASON_MAX} characters)`}
                                  aria-label={`Reason for ${c.name}`}
                                />
                              </EditorialForm>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
              <p className="muted small">Only places a person checked in the last {RECHECK_DAYS} days, open, live and in this area can be added.</p>
            </>
          )}
        </>
      )}
    </>
  );
}

import Link from "next/link";
import { ActionForm } from "@/src/components/ActionForm.tsx";
import { PLACE_KIND_DECISIONS } from "@/src/contract/admin.ts";
import { formatTime } from "@/src/lib/format.ts";
import { CATEGORY, inWords } from "@/src/lib/words.ts";
import { placeKindCounts, placeKindQueue, placeName } from "@/src/server/data.ts";
import { requireStaff } from "@/src/server/session.ts";
import { isKindDecision, KIND_LABELS, kindLabel, kindTotals, sourceCategory } from "./kinds.ts";

export const metadata = { title: "Categories" };

export default async function Categories({ searchParams }: { searchParams?: Promise<{ saved?: string }> }) {
  const staff = await requireStaff("categories");
  const id = (await searchParams)?.saved ?? "";
  const saved = /^[0-9a-f-]{36}$/i.test(id) ? await placeName(staff, id) : null;
  const [{ items, total }, counts] = await Promise.all([placeKindQueue(staff), placeKindCounts(staff)]);
  const t = kindTotals(counts);
  const n = (v: number) => v.toLocaleString("en-KE");
  return (
    <>
      <h1>Categories</h1>
      {saved ? (
        <div className="msg ok" role="status" data-testid="kind-saved">
          Saved: {saved} is sorted.
        </div>
      ) : null}
      <p className="muted">
        Every place gets one going-out kind. The sorting job uses the source&apos;s own category first, then a small model for the unclear ones. The places below are the ones it was not sure
        about. Accept the suggestion or pick another. &ldquo;Everyday&rdquo; hides a place from going-out lists. Your choice is final: the job never changes it.
      </p>
      <div className="tiles">
        <div className={`tile ${t.review ? "alert" : ""}`}>
          <div className="n">{n(t.review)}</div>
          <div className="l">Waiting for a person</div>
        </div>
        <div className="tile">
          <div className="n">{n(t.pending)}</div>
          <div className="l">Not sorted yet</div>
        </div>
        <div className="tile">
          <div className="n">{n(t.sorted - t.everyday)}</div>
          <div className="l">Going out, with a kind</div>
        </div>
        <div className="tile">
          <div className="n">{n(t.outside)}</div>
          <div className="l">Going out, outside the list</div>
        </div>
        <div className="tile">
          <div className="n">{n(t.everyday)}</div>
          <div className="l">Everyday (hidden)</div>
        </div>
      </div>
      {items.length === 0 ? (
        <p className="muted">Nothing waiting.</p>
      ) : (
        <table data-testid="categories-table">
          <thead>
            <tr>
              <th>Place</th>
              <th>Area</th>
              <th>Source category</th>
              <th>Suggested</th>
              <th>Why</th>
              <th>Decide</th>
            </tr>
          </thead>
          <tbody>
            {items.map((r) => (
              <tr key={r.place_id} data-testid="category-row">
                <td>
                  <Link href={`/places/${r.place_id}`}>{r.name}</Link>
                  <div className="small muted">now: {inWords(CATEGORY, r.category)}</div>
                </td>
                <td className="small">{r.area_name ?? "—"}</td>
                <td className="small">{sourceCategory(r)}</td>
                <td>
                  {kindLabel(r.suggested)}
                  {r.confidence !== null && r.suggested ? <div className="small muted">{Math.round(Number(r.confidence) * 100)}% sure</div> : null}
                </td>
                <td className="small">
                  {r.why ?? "—"}
                  <div className="muted">{formatTime(r.queued_at)}</div>
                </td>
                <td>
                  {isKindDecision(r.suggested) ? (
                    <ActionForm action="placeKind.set" fixed={{ placeId: r.place_id, kind: r.suggested }} submit="Accept" inline testId="kind-accept" goTo={`/categories?saved=${r.place_id}`} />
                  ) : null}
                  <ActionForm action="placeKind.set" fixed={{ placeId: r.place_id }} submit="Save" variant="plain" inline testId="kind-pick" goTo={`/categories?saved=${r.place_id}`}>
                    <div className="field">
                      <select name="kind" aria-label="Kind" defaultValue="" required>
                        <option value="" disabled>
                          Pick another…
                        </option>
                        {PLACE_KIND_DECISIONS.map((k) => (
                          <option key={k} value={k}>
                            {KIND_LABELS[k]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </ActionForm>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {total > items.length ? (
        <p className="small muted" data-testid="categories-limit">
          showing the oldest {items.length} of {n(total)}
        </p>
      ) : null}
      <p className="small muted">
        A place in &ldquo;other&rdquo; that is going out but none of the eight (a gallery, a park) needs its category set on its Places page first. Every decision is written to the activity log.
      </p>
    </>
  );
}

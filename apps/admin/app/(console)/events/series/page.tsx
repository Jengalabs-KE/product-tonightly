import { ActionForm } from "@/src/components/ActionForm.tsx";
import { seriesList } from "@/src/server/data.ts";
import { requireStaff } from "@/src/server/session.ts";
import { formatDay, show } from "@/src/lib/format.ts";

export const metadata = { title: "Recurring events" };

const MONTHS = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export default async function Series() {
  const staff = await requireStaff("events");
  const list = await seriesList(staff);
  return (
    <>
      <h1>Recurring events</h1>
      <p className="muted">Annual and repeating events we expect (festivals, monthly markets). Set the next window so discovery looks for them in time.</p>
      <table>
        <thead>
          <tr>
            <th>Series</th>
            <th>Organiser</th>
            <th>Usual month</th>
            <th>Rule</th>
            <th>Next window</th>
            <th>Correct</th>
          </tr>
        </thead>
        <tbody>
          {list.length === 0 ? (
            <tr>
              <td colSpan={6} className="muted">No series yet.</td>
            </tr>
          ) : (
            list.map((s) => (
              <tr key={String(s.id)}>
                <td>{String(s.title)}</td>
                <td>{show(s.organiser_name)}</td>
                <td>{MONTHS[Number(s.usual_month)] || "—"}</td>
                <td className="small mono">{show(s.recurrence_rule)}</td>
                <td>
                  {formatDay(s.next_window_start as string | null)} – {formatDay(s.next_window_end as string | null)}
                </td>
                <td>
                  <details>
                    <summary>Correct this series</summary>
                    <ActionForm action="series.save" fixed={{ seriesId: s.id }} submit="Save" variant="plain">
                      <p className="small muted">Fill only what is wrong.</p>
                      <div className="field">
                        <label htmlFor={`t-${String(s.id)}`}>Title</label>
                        <input id={`t-${String(s.id)}`} name="fields.title" placeholder={String(s.title)} />
                      </div>
                      <div className="field">
                        <label htmlFor={`o-${String(s.id)}`}>Organiser (business name)</label>
                        <input id={`o-${String(s.id)}`} name="fields.organiser_name" placeholder={show(s.organiser_name)} />
                      </div>
                      <div className="field">
                        <label htmlFor={`m-${String(s.id)}`}>Usual month (1–12)</label>
                        <input id={`m-${String(s.id)}`} name="fields.usual_month" data-type="number" placeholder={show(s.usual_month)} />
                      </div>
                      <div className="field">
                        <label htmlFor={`r-${String(s.id)}`}>Recurrence rule</label>
                        <input id={`r-${String(s.id)}`} name="fields.recurrence_rule" placeholder={show(s.recurrence_rule)} />
                      </div>
                      <div className="field">
                        <label htmlFor={`ws-${String(s.id)}`}>Window starts</label>
                        <input id={`ws-${String(s.id)}`} type="date" name="fields.next_window_start" />
                      </div>
                      <div className="field">
                        <label htmlFor={`we-${String(s.id)}`}>Window ends</label>
                        <input id={`we-${String(s.id)}`} type="date" name="fields.next_window_end" />
                      </div>
                    </ActionForm>
                  </details>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
      <h2>Add a series</h2>
      <div className="panel" style={{ maxWidth: 560 }}>
        <ActionForm action="series.save" fixed={{ seriesId: null }} submit="Add series">
          <div className="field">
            <label htmlFor="s-title">Title</label>
            <input id="s-title" name="fields.title" required />
          </div>
          <div className="field">
            <label htmlFor="s-org">Organiser (business name)</label>
            <input id="s-org" name="fields.organiser_name" />
          </div>
          <div className="field">
            <label htmlFor="s-month">Usual month (1–12)</label>
            <input id="s-month" name="fields.usual_month" data-type="number" />
          </div>
          <div className="field">
            <label htmlFor="s-rule">Recurrence rule</label>
            <input id="s-rule" name="fields.recurrence_rule" placeholder="FREQ=YEARLY;BYMONTH=9" />
          </div>
          <div className="field">
            <label htmlFor="s-ws">Next window starts</label>
            <input id="s-ws" name="fields.next_window_start" type="date" />
          </div>
          <div className="field">
            <label htmlFor="s-we">Next window ends</label>
            <input id="s-we" name="fields.next_window_end" type="date" />
          </div>
        </ActionForm>
      </div>
    </>
  );
}

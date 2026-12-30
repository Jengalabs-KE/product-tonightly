import { requireStaff } from "@/src/server/session.ts";
import { readWeekly } from "@/src/server/weekly.ts";
import { nairobiToday } from "@/src/lib/format.ts";

export const metadata = { title: "Weekly summary" };

export default async function Weekly({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const staff = await requireStaff("weekly");
  const sp = await searchParams;
  const read = await readWeekly(staff, sp.week || undefined);
  const week = read.ok ? read.report.summary.week : null;
  // A week with no plan still holds its splits back, by rule: say there is nothing behind them.
  const empty = read.ok && read.report.sections.find((s) => s.title === "Plans")?.rows[0]?.[1] === "0";
  return (
    <>
      <h1>Weekly summary</h1>
      <p className="muted">How the test groups got on: counts, then what testers said, in their own words and with no names. It is sent to nobody.</p>
      <form className="inline-form" style={{ margin: "12px 0" }}>
        <div className="field">
          <label htmlFor="week">Any day in the week</label>
          <input id="week" name="week" type="date" defaultValue={week?.monday ?? sp.week ?? ""} />
        </div>
        <button type="submit">Show</button>
      </form>
      {!read.ok ? (
        <p className="msg bad" role="alert">
          {read.message}
        </p>
      ) : (
        <>
          <div className="spread">
            <p>
              <strong>
                {week!.monday} to {week!.sunday}
              </strong>
              {week!.ended ? "" : week!.monday > nairobiToday() ? " (has not started yet)" : " (not ended yet)"}
            </p>
            {/* A plain link: the file is made again, for a signed-in admin, when it is asked for. */}
            <a href={`/weekly/file?week=${week!.monday}`} download={read.report.file.name} data-testid="weekly-file">
              Download the file
            </a>
          </div>
          {empty ? (
            <p data-testid="empty-week">No plan was started in this week, so there is nothing to count. Where a table says “held back”, nothing is behind it.</p>
          ) : null}
          {read.report.sections.map((section) => (
            <section key={section.title}>
              <h2>{section.title}</h2>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      {section.head.map((h, i) => (
                        <th key={i}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {section.rows.map((row) => (
                      <tr key={row[0]}>
                        {row.map((cell, i) => (
                          <td key={i}>{cell}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
          <section data-testid="feedback-by-screen">
            <h2>Feedback by screen</h2>
            {read.report.feedback.length === 0 ? <p className="muted">No feedback this week.</p> : null}
            {read.report.feedback.map((s) => (
              <div key={s.screen}>
                <h3>
                  {s.screen} ({s.items.length})
                </h3>
                <ul>
                  {s.items.map((item, i) => (
                    <li key={i}>
                      <p>{item.words}</p>
                      <p className="small muted">{[item.mood, item.app, item.day].filter(Boolean).join(" · ")}</p>
                      {item.picture ? (
                        <img src={`data:image/jpeg;base64,${item.picture}`} alt="Picture the tester added" style={{ maxWidth: 240, maxHeight: 480 }} />
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
          <h2>How to read this</h2>
          <ul className="small muted">
            {read.report.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

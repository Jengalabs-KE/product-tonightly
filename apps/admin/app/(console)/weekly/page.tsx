import { requireStaff } from "@/src/server/session.ts";
import { readWeekly } from "@/src/server/weekly.ts";

export const metadata = { title: "Weekly summary" };

export default async function Weekly({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const staff = await requireStaff("weekly");
  const sp = await searchParams;
  const read = await readWeekly(staff, sp.week || undefined);
  const week = read.ok ? read.report.summary.week : null;
  return (
    <>
      <h1>Weekly summary</h1>
      <p className="muted">How the test groups got on. Counts only: no names, numbers, messages or places. It is sent to nobody.</p>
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
              {week!.ended ? "" : " (not ended yet)"}
            </p>
            {/* A plain link: the file is made again, for a signed-in admin, when it is asked for. */}
            <a href={`/weekly/file?week=${week!.monday}`} download={read.report.file.name} data-testid="weekly-file">
              Download the file
            </a>
          </div>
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
          {/* pt5: the feedback by screen goes here. */}
          <section data-testid="feedback-by-screen">
            <h2>Feedback by screen</h2>
            <p className="muted">Not collected yet.</p>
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

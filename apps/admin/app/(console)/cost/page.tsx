import { ActionForm } from "@/src/components/ActionForm.tsx";
import { costOverview } from "@/src/server/data.ts";
import { requireStaff } from "@/src/server/session.ts";
import { formatDay, nairobiToday, show, usd } from "@/src/lib/format.ts";

export const metadata = { title: "Cost" };

export default async function Cost() {
  const staff = await requireStaff("cost");
  const d = await costOverview(staff);
  const isFounder = staff.roles.includes("founder");
  const today = nairobiToday();
  const todays = d.budgets.filter((b) => b.day === today);
  const byDay = new Map<string, number>();
  for (const s of d.spend) byDay.set(String(s.day), (byDay.get(String(s.day)) ?? 0) + Number(s.cost_micro_usd ?? 0));
  const breaker = (d.breaker ?? {}) as { warn?: number; trip?: number; never_cut?: string[] };
  return (
    <>
      <h1>Cost</h1>
      <p className="muted">
        Daily spend per service against its cap (stage: {show(d.stage)}). At {Math.round((breaker.warn ?? 0.7) * 100)}% the founder and ops are alerted; at {Math.round((breaker.trip ?? 1) * 100)}% the
        breaker trips: answers come from our data and cache, extraction pauses except for events in the next 48 hours.{" "}
        {breaker.never_cut?.length ? `Never cut: ${breaker.never_cut.join(", ").replaceAll("_", " ")}.` : ""}
      </p>
      <h2>Today ({formatDay(today)})</h2>
      <table data-testid="budget-table">
        <thead>
          <tr>
            <th>Service</th>
            <th className="num">Spend</th>
            <th className="num">Cap</th>
            <th>Breaker</th>
            {isFounder ? <th>Move today&apos;s cap (founder)</th> : null}
          </tr>
        </thead>
        <tbody>
          {todays.length === 0 ? (
            <tr>
              <td colSpan={isFounder ? 5 : 4} className="muted">
                No budget rows for today yet. The worker writes them with the first paid call of the day.
              </td>
            </tr>
          ) : (
            todays.map((b) => (
              <tr key={String(b.service)}>
                <td>{String(b.service)}</td>
                <td className="num">{usd(b.spend_micro_usd as number)}</td>
                <td className="num">{usd(b.cap_micro_usd as number)}</td>
                <td>
                  <span className={`badge ${b.breaker_state === "ok" ? "ok" : b.breaker_state === "tripped" ? "bad" : "warn"}`}>{String(b.breaker_state)}</span>
                </td>
                {isFounder ? (
                  <td>
                    <ActionForm action="budget.cap" fixed={{ day: today, service: b.service }} submit="Set cap" variant="plain" inline>
                      <div className="field">
                        <input name="capMicroUsd" data-type="usd" placeholder="New cap in dollars, e.g. 15" aria-label="New cap in dollars" required />
                      </div>
                      <div className="field">
                        <input name="reason" placeholder="Why (required)" aria-label="Why" required minLength={3} />
                      </div>
                    </ActionForm>
                  </td>
                ) : null}
              </tr>
            ))
          )}
        </tbody>
      </table>

      <h2>Last 14 days</h2>
      <table>
        <thead>
          <tr>
            <th>Day</th>
            <th>Service</th>
            <th className="num">Runs</th>
            <th className="num">Failed</th>
            <th className="num">Cost</th>
          </tr>
        </thead>
        <tbody>
          {d.spend.length === 0 ? (
            <tr>
              <td colSpan={5} className="muted">No paid calls recorded.</td>
            </tr>
          ) : (
            d.spend.map((s, i) => (
              <tr key={i}>
                <td>{formatDay(String(s.day))}</td>
                <td>{String(s.service)}</td>
                <td className="num">{show(s.runs)}</td>
                <td className="num">{show(s.failed)}</td>
                <td className="num">{usd(s.cost_micro_usd as number)}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
      <h2>Breaker history</h2>
      <table className="small">
        <tbody>
          {d.budgets
            .filter((b) => b.breaker_state !== "ok")
            .map((b, i) => (
              <tr key={i}>
                <td>{formatDay(String(b.day))}</td>
                <td>{String(b.service)}</td>
                <td>{String(b.breaker_state)}</td>
                <td className="num">
                  {usd(b.spend_micro_usd as number)} of {usd(b.cap_micro_usd as number)}
                </td>
              </tr>
            ))}
        </tbody>
      </table>
      <p className="small muted">Total in the last 14 days: {usd([...byDay.values()].reduce((a, b) => a + b, 0))}.</p>
    </>
  );
}

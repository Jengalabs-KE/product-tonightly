import { ActionForm } from "@/src/components/ActionForm.tsx";
import { costOverview } from "@/src/server/data.ts";
import { requireStaff } from "@/src/server/session.ts";
import { formatDay, nairobiToday, show, usd } from "@/src/lib/format.ts";
import { BREAKER_STATE, SERVICE, inWords, spendService } from "@/src/lib/words.ts";

export const metadata = { title: "Cost" };

export default async function Cost() {
  const staff = await requireStaff("cost");
  const d = await costOverview(staff);
  const isFounder = staff.roles.includes("founder");
  const today = nairobiToday();
  const todays = d.budgets.filter((b) => b.day === today);
  // The total comes from the daily budget, which holds every metered service. The run log below does not (no WhatsApp).
  const since = new Date(Date.parse(today) - 13 * 86_400_000).toISOString().slice(0, 10);
  const budgets = d.budgets.filter((b) => String(b.day) >= since);
  const spend = d.spend.filter((s) => String(s.day) >= since);
  const total = budgets.reduce((sum, b) => sum + Number(b.spend_micro_usd ?? 0), 0);
  const breaker = (d.breaker ?? {}) as { warn?: number; trip?: number; never_cut?: string[] };
  return (
    <>
      <h1>Cost</h1>
      <p className="muted">
        Daily spend per service against its cap (stage: {show(d.stage)}). At {Math.round((breaker.warn ?? 0.7) * 100)}% the service is marked here, but the app sends no message to the founder or ops; at {Math.round((breaker.trip ?? 1) * 100)}% the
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
                <td>{inWords(SERVICE, b.service)}</td>
                <td className="num">{usd(b.spend_micro_usd as number)}</td>
                <td className="num">{usd(b.cap_micro_usd as number)}</td>
                <td>
                  <span className={`badge ${b.breaker_state === "ok" ? "ok" : b.breaker_state === "tripped" ? "bad" : "warn"}`}>{inWords(BREAKER_STATE, b.breaker_state)}</span>
                </td>
                {isFounder ? (
                  <td>
                    <ActionForm action="budget.cap" fixed={{ day: today, service: b.service }} submit="Set cap" variant="plain" inline>
                      <div className="field">
                        <input name="capMicroUsd" data-type="usd" placeholder="New cap in dollars, up to 1,000" aria-label="New cap in dollars" required />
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
      <p>Total in the last 14 days: {usd(total)}.</p>
      <p className="small muted">
        This adds up every service in the daily budget. It leaves out bills the app does not record, such as hosting, sign-in text messages and the model that reads venue replies (off unless switched on).
      </p>
      <p className="small muted">The table below lists agent, finder and discovery source runs only. WhatsApp spend is not in it.</p>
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
          {spend.length === 0 ? (
            <tr>
              <td colSpan={5} className="muted">No paid calls recorded.</td>
            </tr>
          ) : (
            spend.map((s, i) => (
              <tr key={i}>
                <td>{formatDay(String(s.day))}</td>
                <td>{spendService(s.service)}</td>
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
          {budgets
            .filter((b) => b.breaker_state !== "ok")
            .map((b, i) => (
              <tr key={i}>
                <td>{formatDay(String(b.day))}</td>
                <td>{inWords(SERVICE, b.service)}</td>
                <td>{inWords(BREAKER_STATE, b.breaker_state)}</td>
                <td className="num">
                  {usd(b.spend_micro_usd as number)} of {usd(b.cap_micro_usd as number)}
                </td>
              </tr>
            ))}
        </tbody>
      </table>
    </>
  );
}

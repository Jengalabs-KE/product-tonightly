import { EMPTY, EmptyLine } from "@/src/components/Empty.tsx";
import { formatTime, relative } from "@/src/lib/format.ts";
import type { Staff } from "@/src/server/session.ts";
import { staffClient } from "@/src/server/supabase.ts";
import { ALERT_COLS, NIGHT_COLS, reportErrors, reportNumber, sortAlerts, type Alert, type Night } from "./discovery.ts";

/**
 * What the nightly finder raised (open alerts) and how its last nights went, read-only, under the
 * queue: the curator sees a blocked source or a night that did not finish without leaving the
 * console. Both tables are staff-readable (B26); a failed read says so in words and does not hide
 * the queue above it.
 */
export async function DiscoveryPanel({ staff }: { staff: Staff }) {
  const c = staffClient(staff.accessToken);
  const [alerts, nights] = await Promise.all([
    c.from("discovery_alerts").select(ALERT_COLS).is("resolved_at", null).order("last_at", { ascending: false }).limit(30),
    c.from("discovery_nights").select(NIGHT_COLS).order("night", { ascending: false }).limit(7),
  ]);
  const failed = alerts.error ?? nights.error;
  if (failed) {
    return (
      <section aria-label="Discovery" data-testid="discovery">
        <h2>Discovery</h2>
        <div className="msg bad" role="alert">
          Could not read the finder&apos;s alerts and night reports: {failed.message}
        </div>
      </section>
    );
  }
  const open = sortAlerts((alerts.data ?? []) as Alert[]);
  const list = (nights.data ?? []) as Night[];
  return (
    <section aria-label="Discovery" data-testid="discovery">
      <h2>Discovery</h2>
      <p className="muted small">What the nightly finder raised and how its last nights went. Alerts close themselves when the cause is gone.</p>
      <h3>Open alerts</h3>
      {open.length === 0 ? (
        <EmptyLine text={EMPTY.alerts} testId="no-alerts" />
      ) : (
        <table data-testid="alerts">
          <thead>
            <tr>
              <th>Severity</th>
              <th>What</th>
              <th>Since</th>
              <th className="num">Times</th>
            </tr>
          </thead>
          <tbody>
            {open.map((a) => (
              <tr key={a.id} data-testid="alert" data-severity={a.severity}>
                <td>
                  <span className={`badge ${a.severity === "critical" ? "bad" : a.severity === "warn" ? "warn" : ""}`}>{a.severity}</span>
                </td>
                <td>
                  {a.message} <span className="muted small">({a.kind})</span>
                </td>
                <td>{relative(a.first_at)}</td>
                <td className="num">{a.times}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <h3>Last nights</h3>
      {list.length === 0 ? (
        <EmptyLine text={EMPTY.nights} testId="no-nights" />
      ) : (
        <table data-testid="nights">
          <thead>
            <tr>
              <th>Night</th>
              <th>City</th>
              <th className="num">Found</th>
              <th className="num">Published</th>
              <th className="num">Queued</th>
              <th className="num">Held</th>
              <th className="num">Errors</th>
              <th>Finished</th>
            </tr>
          </thead>
          <tbody>
            {list.map((n) => (
              <tr key={n.id}>
                <td>{n.night}</td>
                <td>{n.city}</td>
                <td className="num">{reportNumber(n.report, "found")}</td>
                <td className="num">{reportNumber(n.report, "auto_published")}</td>
                <td className="num">{reportNumber(n.report, "queued")}</td>
                <td className="num">{reportNumber(n.report, "held")}</td>
                <td className="num">{reportErrors(n.report)}</td>
                <td>{n.finished_at ? formatTime(n.finished_at) : <span className="badge warn">did not finish</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

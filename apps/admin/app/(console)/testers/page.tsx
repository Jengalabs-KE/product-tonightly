import { requireStaff } from "@/src/server/session.ts";
import { formatTime } from "@/src/lib/format.ts";
import type { TesterCode } from "@/src/testers/contract.ts";
import { runTesterAction } from "@/src/testers/run.ts";
import { CancelCode, MakeCode } from "@/src/testers/TesterForms.tsx";
import { TESTER_STATE, inWords } from "@/src/lib/words.ts";

export const metadata = { title: "Tester codes" };

export default async function Testers() {
  const staff = await requireStaff("testers");
  const r = await runTesterAction(staff, "tester.list", {});
  const codes = r.ok ? (r.result as TesterCode[]) : [];
  return (
    <>
      <h1>Tester codes</h1>
      <p className="muted">
        Each person in the test group signs in with their phone number and their own code. A code works for that number
        only, as often as they need, until its last day. Cancelling it signs them out at once. Send the privacy notice
        before you ask for a number.
      </p>
      {r.ok ? null : <div className="msg bad" role="alert">{r.error.message}</div>}
      <div className="panel">
        <h3>Make a code</h3>
        <MakeCode />
      </div>
      <table data-testid="tester-codes">
        <thead>
          <tr>
            <th>Label</th>
            <th>State</th>
            <th>First used</th>
            <th>Ends</th>
            <th>Cancel</th>
          </tr>
        </thead>
        <tbody>
          {codes.length === 0 ? (
            <tr>
              <td colSpan={5} className="muted">{r.ok ? "No codes yet." : "Not loaded."}</td>
            </tr>
          ) : (
            codes.map((c) => (
              <tr key={c.id}>
                <td>{c.label}</td>
                <td>{inWords(TESTER_STATE, c.state)}</td>
                <td className="small">{c.firstUsedAt ? formatTime(c.firstUsedAt) : ""}</td>
                <td className="small">{formatTime(c.endsAt)}</td>
                <td>{c.state === "cancelled" ? null : <CancelCode id={c.id} label={c.label} />}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </>
  );
}

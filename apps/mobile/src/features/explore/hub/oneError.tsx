/**
 * One error on a page of rows that each load alone (F19). The topmost row that failed shows the error, for the whole
 * page when no row has loaded, and its "Try again" asks for every row that failed. The other failed rows say one line
 * when something else has loaded, and nothing when nothing has.
 */
import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from "react";

type Row = { failed: boolean; reload: () => void };
type Rows = Readonly<Record<string, Row>>;
type Page = { order: readonly string[]; rows: Rows; report: (key: string, row: Row | null) => void };

const Ctx = createContext<Page | null>(null);

export function OneErrorProvider({ order, children }: { order: readonly string[]; children: ReactNode }) {
  const [rows, setRows] = useState<Rows>({});
  const report = useCallback((key: string, row: Row | null) => setRows((all) => {
    const was = all[key];
    if (row ? was?.failed === row.failed && was.reload === row.reload : !was) return all;
    const next = { ...all };
    if (row) next[key] = row;
    else delete next[key];
    return next;
  }), []);
  const page = useMemo(() => ({ order, rows, report }), [order, rows, report]);
  return <Ctx.Provider value={page}>{children}</Ctx.Provider>;
}

export type Failure = { show: "error" | "line" | "nothing"; /** The error stands for the whole page. */ page: boolean; retry: () => void };

/** What this row draws when it failed; null when it did not. `load`: null for a row that has nothing to say either way. */
export function useOneError(key: string, load: { status: "loading" | "ready" | "error"; data?: unknown; reload: () => void } | null): Failure | null {
  const page = useContext(Ctx);
  const report = page?.report;
  const failed = load?.status === "error" && !load.data;
  const settled = load !== null && load.status !== "loading";
  const reload = load?.reload;
  useLayoutEffect(() => {
    report?.(key, settled && reload ? { failed, reload } : null);
  }, [report, key, settled, failed, reload]);
  if (!failed || !reload) return null;
  if (!page) return { show: "error", page: false, retry: reload };
  const down = page.order.filter((k) => k === key || page.rows[k]?.failed);
  const some = Object.entries(page.rows).some(([k, r]) => k !== key && !r.failed);
  const retry = () => {
    reload();
    for (const k of down) if (k !== key) page.rows[k]?.reload();
  };
  if (down[0] === key) return { show: "error", page: !some && down.length > 1, retry };
  return { show: some ? "line" : "nothing", page: false, retry };
}

import Link from "next/link";
import { TrendingQueue } from "@/src/components/TrendingQueue.tsx";
import { TrendingRunNow } from "@/src/components/TrendingRunNow.tsx";
import { canRunTrendingNow } from "@/src/lib/roles.ts";
import { requireStaff } from "@/src/server/session.ts";
import { listTrending, type TrendingQueueRow, type TrendingStatus } from "@/src/server/trending.ts";

export const metadata = { title: "Trending now" };

const TABS: readonly (readonly [TrendingStatus, string])[] = [
  ["waiting", "Waiting"],
  ["published", "Published"],
  ["rejected", "Rejected"],
  ["withdrawn", "Taken down"],
  ["ended", "Ended"],
];

/**
 * Trending now: the queue of new and rising events and places, refreshed every hour from real activity
 * (saves, Takes, people in on a Plan, ticket and menu taps, mentions, new listings). A curator, ops or
 * the founder publishes with one tap; nothing reaches the app before that.
 */
export default async function Trending({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const staff = await requireStaff("trending");
  const sp = await searchParams;
  const status: TrendingStatus = TABS.find(([s]) => s === sp.status)?.[0] ?? "waiting";
  let entries: TrendingQueueRow[] = [];
  let failed: string | null = null;
  try {
    entries = await listTrending({ status });
  } catch (e) {
    failed = e instanceof Error ? e.message : "Could not read the Trending queue.";
  }
  return (
    <>
      <div className="spread">
        <h1>Trending now</h1>
        {canRunTrendingNow(staff.roles) ? <TrendingRunNow /> : null}
      </div>
      <p className="muted small">
        The list is built every hour from real activity only. New and rising items wait here. Publish shows an item in the app&apos;s Trending list at
        once; it leaves by itself when it drops off the list. Reject and Take down ask for a reason, which goes in the activity log.
      </p>
      <nav className="row" aria-label="Queue status" style={{ margin: "12px 0" }}>
        {TABS.map(([s, label]) => (
          <Link key={s} href={s === "waiting" ? "/trending" : `/trending?status=${s}`} className={s === status ? "button primary" : "button"} aria-current={s === status ? "page" : undefined}>
            {label}
          </Link>
        ))}
      </nav>
      {failed ? (
        <p className="msg bad" role="alert" data-testid="trending-failed">
          {failed}
        </p>
      ) : (
        <TrendingQueue entries={entries} status={status} />
      )}
    </>
  );
}

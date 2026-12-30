/**
 * The hourly page limit on the database, so Tilly's page reader and services/discovery keep one limit
 * together (services/agents/src/live/page-reads.ts says why). The rows live in discovery's table of what
 * may not be asked again before a moment; a page's key starts with "page:". Discovery removes old rows.
 */
import type { Deps } from "../../deps";
import type { PageReadRows } from "./agents";

export class DbPageReads implements PageReadRows {
  constructor(private readonly deps: Deps) {}

  async take(key: string, now: Date, until: Date, reason: string): Promise<{ until: Date } | null> {
    return this.deps.db.service(null, async (tx) => {
      // One statement takes the page or leaves it (the same one as `claim_page` in discovery's store.py).
      const got = await tx`
        insert into public.discovery_host_blocks (host, until, reason, created_at, updated_at)
        values (${key}, ${until}, ${reason}, ${now}, ${now})
        on conflict (host) do update set until = excluded.until, reason = excluded.reason, updated_at = excluded.updated_at
          where discovery_host_blocks.until <= ${now}
        returning host`;
      if (got.length) return null;
      const [held] = await tx<{ until: Date }[]>`select until from public.discovery_host_blocks where host = ${key}`;
      return { until: held ? new Date(held.until) : until };
    });
  }

  async note(key: string, reason: string): Promise<void> {
    await this.deps.db.service(null, (tx) => tx`update public.discovery_host_blocks set reason = ${reason} where host = ${key}`);
  }
}

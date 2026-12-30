/**
 * The hourly page limit on the database, so Tilly's page reader and services/discovery keep one limit
 * together (services/agents/src/live/page-reads.ts says why). The rows live in discovery's table of what
 * may not be asked again before a moment; a page's key starts with "page:". The other rows are hosts that refused
 * one of us and rest. Marks that ran out are removed here and at the start of each discovery run.
 */
import type { Deps } from "../../deps";
import type { PageReadRows } from "./agents";

export class DbPageReads implements PageReadRows {
  constructor(private readonly deps: Deps) {}

  async take(key: string, now: Date, until: Date, reason: string, path?: string): Promise<{ until: Date } | null> {
    // Marks that ran out go, a few at a time; one that somebody is taking right now is left to them. In a step of its
    // own, so nobody waits for these rows while we wait for theirs; if it fails, the next reader tidies up.
    await this.deps.db.service(null, (tx) => tx`
      delete from public.discovery_host_blocks where host in (
        select host from public.discovery_host_blocks where host like 'page:%' and until <= ${now} limit 200 for update skip locked)`).catch(() => undefined);
    return this.deps.db.service(null, async (tx) => {
      // The path's row is held from the start, so a pasted link claimed in the same moment waits for this one.
      if (path) await tx`
        insert into public.discovery_host_blocks (host, until, reason, created_at, updated_at) values (${path}, ${now}, ${reason}, ${now}, ${now})
        on conflict (host) do update set updated_at = excluded.updated_at`;
      // One statement takes the page or leaves it (the same one as `claim_page` in discovery's store.py).
      const got = await tx`
        insert into public.discovery_host_blocks (host, until, reason, created_at, updated_at)
        values (${key}, ${until}, ${reason}, ${now}, ${now})
        on conflict (host) do update set until = excluded.until, reason = excluded.reason, updated_at = excluded.updated_at
          where discovery_host_blocks.until <= ${now}
        returning host`;
      if (got.length) {
        if (path) await tx`update public.discovery_host_blocks set until = ${until}, reason = ${reason} where host = ${path}`;
        return null;
      }
      const [held] = await tx<{ until: Date }[]>`select until from public.discovery_host_blocks where host = ${key}`;
      return { until: held ? new Date(held.until) : until };
    });
  }

  async note(key: string, reason: string): Promise<void> {
    await this.deps.db.service(null, (tx) => tx`update public.discovery_host_blocks set reason = ${reason} where host = ${key}`);
  }

  async restsUntil(host: string, now: Date): Promise<Date | null> {
    return this.deps.db.service(null, async (tx) => {
      const [row] = await tx<{ until: Date }[]>`select until from public.discovery_host_blocks where host = ${host} and until > ${now}`;
      return row ? new Date(row.until) : null;
    });
  }

  async rest(host: string, reason: string, until: Date): Promise<void> {
    // As `block_host` in discovery's store.py. A longer rest that is there already stays.
    await this.deps.db.service(null, (tx) => tx`
      insert into public.discovery_host_blocks (host, until, reason) values (${host}, ${until}, ${reason.slice(0, 200)})
      on conflict (host) do update set until = greatest(discovery_host_blocks.until, excluded.until), reason = excluded.reason, updated_at = now()`);
  }
}

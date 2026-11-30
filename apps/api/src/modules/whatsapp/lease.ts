import type { Db, Tx } from "../../lib/db";
import type { SendKeyStore } from "./lib";
import { IDEMPOTENCY_TTL_MS } from "./lib";

/**
 * One WhatsApp worker at a time holds the gateway (its state lives in that process between writes).
 * The lease is a row with an epoch that goes up each time a new holder takes it. Every write of
 * gateway state and every send-key claim checks holder and epoch in the same statement, so a
 * worker that lost the lease (paused, cut off from the database) cannot send or overwrite rows.
 */
export class Lease {
  epoch = 0;
  private until = 0;

  constructor(
    private readonly db: Db,
    readonly holder: string,
    private readonly seconds: number,
  ) {}

  /**
   * Takes or renews the lease. `kept`: still ours at the same epoch. `new`: ours at a new epoch
   * (first start, or someone else held it in between: reload the state). null: another live worker holds it.
   */
  async acquire(): Promise<"kept" | "new" | null> {
    const [r] = await this.db.service(null, (tx) => tx<{ holder: string; epoch: number; until: Date }[]>`
      insert into public.whatsapp_lease (name, holder, epoch, lease_until)
      values ('gateway', ${this.holder}, 1, now() + make_interval(secs => ${this.seconds}))
      on conflict (name) do update set
        epoch = case when public.whatsapp_lease.holder = excluded.holder and public.whatsapp_lease.lease_until > now()
                     then public.whatsapp_lease.epoch else public.whatsapp_lease.epoch + 1 end,
        holder = excluded.holder, lease_until = excluded.lease_until, updated_at = now()
       where public.whatsapp_lease.holder = excluded.holder or public.whatsapp_lease.lease_until <= now()
      returning holder, epoch, lease_until as until`);
    if (!r) {
      this.epoch = 0;
      return null;
    }
    const kept = r.epoch === this.epoch;
    this.epoch = r.epoch;
    this.until = new Date(r.until).getTime();
    return kept ? "kept" : "new";
  }

  /** Still ours by our own clock (cheap check before work; the database check is the real one). */
  fresh(now = Date.now()): boolean {
    return this.epoch > 0 && now < this.until - 2000;
  }

  /** Inside a transaction: throws unless we still hold the lease at this epoch. Locks the lease row. */
  async fence(tx: Tx): Promise<void> {
    const [r] = await tx<{ ok: boolean }[]>`
      select exists (select 1 from public.whatsapp_lease where name = 'gateway' and holder = ${this.holder}
                      and epoch = ${this.epoch} and lease_until > now()) as ok`;
    if (!r?.ok) throw new LostLease();
  }

  async release(): Promise<void> {
    await this.db.service(null, (tx) => tx`
      update public.whatsapp_lease set lease_until = now(), updated_at = now() where name = 'gateway' and holder = ${this.holder}`);
    this.epoch = 0;
  }
}

export class LostLease extends Error {
  constructor() {
    super("this worker no longer holds the WhatsApp lease");
    this.name = "LostLease";
  }
}

/**
 * Send idempotency keys in the database (plan/03 8.4). A key is claimed before the call to Meta
 * and marked sent after. A claim left by a crash keeps blocking that message: at most once.
 */
export class PgSendKeys implements SendKeyStore {
  constructor(
    private readonly db: Db,
    private readonly lease: Lease,
  ) {}

  async claim(key: string): Promise<boolean> {
    return this.db.service(null, async (tx) => {
      await this.lease.fence(tx);
      const rows = await tx`insert into public.whatsapp_send_keys (key, state, holder) values (${key}, 'claimed', ${this.lease.holder})
                            on conflict (key) do nothing returning key`;
      return rows.length === 1;
    });
  }

  async sent(key: string, messageId: string): Promise<void> {
    await this.db.service(null, (tx) => tx`
      update public.whatsapp_send_keys set state = 'sent', message_id = ${messageId}, sent_at = now(), updated_at = now() where key = ${key}`);
  }

  async release(key: string): Promise<void> {
    await this.db.service(null, (tx) => tx`delete from public.whatsapp_send_keys where key = ${key} and state = 'claimed'`);
  }

  async sweep(): Promise<number> {
    const rows = await this.db.service(null, (tx) => tx`
      delete from public.whatsapp_send_keys where state = 'sent' and sent_at < now() - make_interval(secs => ${IDEMPOTENCY_TTL_MS / 1000})
      returning key`);
    return rows.length;
  }
}

/**
 * Database harness for the collections tests: the console's own harness (one transaction per
 * file, rolled back at the end, a made-up world of staff), plus this part's SQL applied inside the
 * same transaction, the 12 rules loaded from ops/collections/collections.toml, and helpers to make
 * venues with a chosen check date. Nothing is left in the database.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import type { AdminResponse } from "../../src/contract/admin.ts";
import { runCollectionSql } from "../../src/collections/run.ts";
import type { CollectionActionName } from "../../src/collections/contract.ts";
import { parseCollections, type CollectionDef } from "../../src/collections/defs.ts";
import { manualRules } from "../../src/collections/rules.ts";
import { Db, type Who } from "../db/harness.ts";

const SQL = join(import.meta.dirname, "../../../../supabase/migrations/20261208171000_ps14_collections.sql");
export const TOML = join(import.meta.dirname, "../../../../ops/collections/collections.toml");

export const definitions = (): CollectionDef[] => parseCollections(readFileSync(TOML, "utf8"));
export const defOf = (slug: string): CollectionDef => {
  const d = definitions().find((x) => x.slug === slug);
  if (!d) throw new Error(`no collection ${slug}`);
  return d;
};

export interface VenueOpts {
  name?: string;
  category?: string;
  subcategory?: string | null;
  /** Days since a person checked it; null means never checked. Default 1. */
  checkedDaysAgo?: number | null;
  status?: string;
  listing?: string;
  booking?: string | null;
  ageLimit?: number | null;
}

export class CollectionsDb extends Db {
  override async open(): Promise<void> {
    await super.open();
    await this.client.query(readFileSync(SQL, "utf8"));
    await this.client.query("select set_config('tonightly.source', '', true)");
  }

  /** Runs a collection action as `who` exactly as the console's door would. */
  run(who: Who | string, name: CollectionActionName, input: Record<string, unknown>): Promise<AdminResponse> {
    const actor = who in this.world.users ? this.world.users[who as Who] : who;
    return runCollectionSql(this.client, actor, name, input, { inTransaction: true });
  }

  async okc(who: Who, name: CollectionActionName, input: Record<string, unknown>): Promise<Record<string, unknown>> {
    const r = await this.run(who, name, input);
    if (!r.ok) throw new Error(`${name} as ${who} failed: ${r.error.code} ${r.error.message}`);
    return (r.result ?? {}) as Record<string, unknown>;
  }

  /** The founder loads the 12 rules from the file, as the screen's button does. */
  async loadRules(): Promise<void> {
    await this.okc("founder", "collection.define", { definitions: definitions() });
  }

  /** A made-up venue in Nairobi with the given state. */
  async venue(o: VenueOpts = {}): Promise<string> {
    const id = await this.placeFrom(
      this.world.vendor,
      o.name ?? `Fixture venue ${randomUUID().slice(0, 6)}`,
      o.category ?? "food",
      -1.2676,
      36.8108,
    );
    const days = o.checkedDaysAgo === undefined ? 1 : o.checkedDaysAgo;
    await this.q(
      `update public.places set subcategory = $2, status = $3, listing_status = $4, booking_method = $5, age_limit = $6,
              last_verified = case when $7::numeric is null then null else now() - ($7::numeric * interval '1 day') end
        where id = $1`,
      [id, o.subcategory ?? null, o.status ?? "open", o.listing ?? "live", o.booking ?? "whatsapp", o.ageLimit ?? null, days],
    );
    return id;
  }

  /** A made-up event in Nairobi: `inDays` from now (negative is past). */
  async event(o: { inDays?: number; status?: string; listing?: string; cityId?: string | null } = {}): Promise<string> {
    const id = randomUUID();
    await this.q(
      `insert into public.events (id, city_id, title, venue_text, starts_at, status, listing_status)
       values ($1, $2, $3, 'Fixture hall', now() + ($4::numeric * interval '1 day'), $5, $6)`,
      [
        id,
        o.cityId === undefined ? this.world.nairobi : o.cityId,
        `Fixture night ${id.slice(0, 6)}`,
        o.inDays ?? 3,
        o.status ?? "scheduled",
        o.listing ?? "live",
      ],
    );
    return id;
  }

  /** The keys a curator ticks for a collection: every rule that only a person can check. */
  confirmAll(slug: string): string[] {
    return manualRules(defOf(slug)).map((r) => r.key);
  }

  /** Starts a collection and returns its row id. */
  async start(slug: string): Promise<string> {
    return (await this.okc("curator", "collection.start", { slug })).id as string;
  }

  /** Adds `n` fresh venues to the collection as the curator. */
  async fill(collection: string, slug: string, n: number): Promise<string[]> {
    const ids: string[] = [];
    for (let i = 0; i < n; i++) {
      const v = await this.venue();
      await this.okc("curator", "collection.add", { collectionId: collection, placeId: v, confirmed: this.confirmAll(slug) });
      ids.push(v);
    }
    return ids;
  }

  async row(collection: string): Promise<{ published: boolean; published_at: string | null; items: { place_id?: string; event_id?: string }[]; slug: string; title: string }> {
    return this.one(`select published, published_at, items, slug, title from public.curated_collections where id = $1`, [collection]);
  }
}

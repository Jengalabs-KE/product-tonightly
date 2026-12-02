import type { Hono } from "hono";
import { venueRoutes } from "../../../../../packages/contracts/src/venues";
import type { Deps } from "../../deps";
import { mountExtraRoutes } from "../whatsapp/mount";
import { type MenuReader, noMenuReader } from "./reader";
import { type VenueRuntime, venueHandlers } from "./routes";
import { type VenueFileStore, venueFilesFromConfig } from "./storage";

export { venueRoutes } from "../../../../../packages/contracts/src/venues";
export { MemoryVenueFiles, SupabaseVenueFiles, type VenueFileStore } from "./storage";
export { type MenuReader, noMenuReader } from "./reader";

export interface VenueOptions {
  /** Where photos, menu pages and claim documents go. Default: Supabase Storage from the API's settings, or none (uploads say "open soon"). */
  files?: VenueFileStore | null;
  /** The menu reader (B26 or B28). Default: none yet; a reading fails with "type your dishes in". */
  reader?: MenuReader;
}

export interface VenueMount {
  /** Waits for menu readings still running (tests). */
  idle(): Promise<void>;
}

/**
 * B44v's routes on the API: the 17 venue routes in packages/contracts/src/venues.ts. One line in
 * apps/api/src/app.ts (the route table), before `app.notFound`:
 *
 *   mountVenues(app, deps);
 *
 * It uses B22's table binder (whatsapp/mount.ts), which applies the same access, rate-limit, input
 * and response rules as the main route table.
 */
export function mountVenues(app: Hono, deps: Deps, opts: VenueOptions = {}): VenueMount {
  const rt: VenueRuntime = {
    files: opts.files === undefined ? venueFilesFromConfig(deps) : opts.files,
    reader: opts.reader ?? noMenuReader,
    readings: new Set(),
  };
  mountExtraRoutes(app, deps, venueRoutes, venueHandlers(rt));
  return {
    async idle() {
      while (rt.readings.size) await Promise.allSettled([...rt.readings]);
    },
  };
}

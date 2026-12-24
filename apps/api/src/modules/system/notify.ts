/**
 * Notifications (B24, services/notify) in the API: the five routes and the worker's notify jobs,
 * including `notify.drain`, which delivers every queued notification (the B24 migration's trigger
 * queues it whenever a notification is written, and a schedule runs it every minute).
 *
 * services/notify is imported by path, as the WhatsApp module does, until apps/api lists
 * "@tonightly/notify" in its package.json.
 */
import type { NotificationSettings } from "@tonightly/contracts";
import type { z } from "zod";
import type { Deps } from "../../deps";
import { bad, notFound } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { mayRemind } from "../../lib/venue-guard";
import { partiesAreOn } from "../parties/off";
import type { JobHandler } from "../../worker/handlers";
import { whatsappNotifyOutbox } from "../whatsapp/jobs";
import {
  createNotifyJobs,
  dryRunWeek,
  ExpoPush,
  getSettings,
  listActivity,
  markOpened,
  MockPush,
  Notifier,
  type PushProvider,
  SettingError,
  updateSetting,
} from "../whatsapp/notify-lib";

/** services/notify's groups are the contract's enum; the response is checked against it at run time. */
type Settings = z.infer<typeof NotificationSettings>;
const settings = (p: Promise<unknown>) => p as Promise<Settings>;

const asBad = (e: unknown): never => {
  if (e instanceof SettingError) throw bad(e.message);
  throw e;
};

export const notifyHandlers: Handlers = {
  getNotificationSettings: handler("getNotificationSettings", ({ deps, user }) => settings(getSettings(deps.db, user.userId, { parties: partiesAreOn(deps) }))),

  updateNotificationSetting: handler("updateNotificationSetting", ({ deps, user, params, body }) =>
    settings(updateSetting(deps.db, user.userId, params.type, body, { parties: partiesAreOn(deps) }).catch(asBad))),

  listActivity: handler("listActivity", ({ deps, user, query }) => listActivity(deps.db, user.userId, { ...query, parties: partiesAreOn(deps) }).catch(asBad)),

  markNotificationOpened: handler("markNotificationOpened", async ({ deps, user, params }) => {
    if (!(await markOpened(deps.db, user.userId, params.notificationId))) throw notFound("No such notification.");
    return { ok: true as const };
  }),

  /** Staff only: what one person would get over a week. Nothing is sent; the look is logged with the reason. */
  notifyDryRun: handler("notifyDryRun", async ({ deps, user, query }) => {
    const [u] = await deps.db.service(user.userId, (tx) => tx<{ id: string }[]>`
      select id from public.users where id = ${query.userId} and deleted_at is null`);
    if (!u) throw notFound("No such person.");
    await deps.db.service(user.userId, (tx) => tx`
      select private.log('notify.dry_run', 'users', ${query.userId}, ${tx.json({ reason: query.reason })})`);
    const config = await new Notifier({ db: deps.db, push: new MockPush() }).config();
    return dryRunWeek(deps.db, query.userId, { from: query.from ? new Date(query.from) : undefined, days: query.days, config, parties: partiesAreOn(deps) });
  }),
};

/**
 * The notifier the worker delivers with: Expo push (free; no account key needed unless enhanced push
 * security is switched on) and WhatsApp through the WhatsApp worker's outbox.
 */
export function workerNotifier(deps: Deps, push?: PushProvider): Notifier {
  return new Notifier({
    db: deps.db,
    push: push ?? new ExpoPush({ fetch, accessToken: process.env.EXPO_ACCESS_TOKEN ?? null }),
    whatsappOutbox: whatsappNotifyOutbox,
    // pt4; and no party notice goes out while parties are off.
    mayGo: async (tx, row) => (partiesAreOn(deps) || !row.type.startsWith("party_")) && mayRemind(deps, tx, row),
    log: deps.log,
  });
}

/** `notify.drain`, `notify.receipts`, `notify.reminders` and the other notify jobs, in the worker's shape. */
export function notifyJobHandlers(deps: Deps, push?: PushProvider): Record<string, JobHandler> {
  const jobs = createNotifyJobs({ db: deps.db, notifier: workerNotifier(deps, push), parties: partiesAreOn(deps) });
  return Object.fromEntries(Object.entries(jobs).map(([kind, fn]) => [kind, (_d: Deps, job) => fn(_d, job)]));
}

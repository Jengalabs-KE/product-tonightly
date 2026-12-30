import type { Config } from "../../config";
import type { Deps } from "../../deps";
import { whatsappEnabled } from "./config";

/**
 * Jobs for the WhatsApp worker while WhatsApp is switched off after it was on. Nobody takes them, and none may be
 * dropped: among them is every no since. So they rest. They stay in the queue, due on a day far ahead, and the
 * server's health check does not take them for a queue that is late. The gateway reads a waiting no whatever its day,
 * so it holds meanwhile. The WhatsApp worker wakes them when it starts, and once a minute after. So does the API when
 * WhatsApp is on: should that worker not start, the health check sees that they wait.
 */
const REST_UNTIL = new Date("2100-01-01T00:00:00Z");
const EVERY_MS = 60_000;

/** Puts the waiting jobs to rest, their tries given back. Not while a WhatsApp worker holds the gateway: then it is on. */
export async function restWhatsappJobs(deps: Deps): Promise<number> {
  const r = await deps.db.service(null, (tx) => tx`
    update public.jobs set run_at = ${REST_UNTIL}, attempts = 0, updated_at = now()
     where kind like 'whatsapp.%' and state = 'queued' and run_at < ${REST_UNTIL}
       and not exists (select 1 from public.whatsapp_lease where lease_until > now())`);
  return r.count;
}

/** They are due again, oldest first (the queue goes by id where the time is the same). */
export async function wakeWhatsappJobs(deps: Deps): Promise<number> {
  const r = await deps.db.service(null, (tx) => tx`
    update public.jobs set run_at = now(), updated_at = now()
     where kind like 'whatsapp.%' and state = 'queued' and run_at >= ${REST_UNTIL}`);
  return r.count;
}

/** Started with the API, which knows the setting (WA_ENABLED). With WhatsApp on it wakes them instead. Returns a stop function. */
export function restWhileOff(deps: Deps, config: Config, env: NodeJS.ProcessEnv = process.env): () => void {
  const on = whatsappEnabled(config, env);
  const pass = () => void (on ? wakeWhatsappJobs(deps) : restWhatsappJobs(deps)).catch((e: unknown) => deps.log.warn(on ? "whatsapp jobs not woken" : "whatsapp jobs not put to rest", { error: e instanceof Error ? e.name : "unknown" }));
  pass();
  const timer = setInterval(pass, EVERY_MS);
  timer.unref();
  return () => clearInterval(timer);
}

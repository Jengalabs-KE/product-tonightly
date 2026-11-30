import type { Config } from "./config";
import type { Db } from "./lib/db";
import { RateLimiter } from "./lib/limits";
import type { IdTokenVerifier, Logger, SmsProvider, StorageClient } from "./lib/providers";

/** Everything a module or job needs. Built once in server.ts / worker.ts, or by a test. */
export interface Deps {
  config: Config;
  db: Db;
  sms: SmsProvider;
  idTokens: IdTokenVerifier;
  storage: StorageClient;
  log: Logger;
  limiter: RateLimiter;
}

export function makeDeps(parts: Omit<Deps, "limiter">): Deps {
  return { ...parts, limiter: new RateLimiter(parts.db, parts.config.hashKey) };
}

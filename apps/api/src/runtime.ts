import type { Config } from "./config";
import { connect } from "./lib/db";
import { jsonLogger, JoseIdTokenVerifier, MemoryStorage, MockSmsProvider, NoSmsProvider, SupabaseStorage, type Logger } from "./lib/providers";
import { makeDeps, type Deps } from "./deps";

/** Real dependencies from the config. The mock SMS provider only exists outside production. */
export function runtimeDeps(config: Config, service: string): Deps {
  const log: Logger = jsonLogger(service);
  const sms =
    config.sms.provider === "mock" && config.env !== "production"
      ? new MockSmsProvider((m) => {
          // Local runs only: show the code so a person can sign in. Never in staging or production.
          if (config.env === "local") log.info("mock sms", { to: m.to.slice(0, 7) + "…", body: m.body });
        })
      : new NoSmsProvider();
  const storage = config.storage.url && config.storage.serviceKey ? new SupabaseStorage(config.storage.url, config.storage.serviceKey) : new MemoryStorage();
  return makeDeps({
    config,
    db: connect(config.databaseUrl),
    sms,
    idTokens: JoseIdTokenVerifier.fromConfig(config),
    storage,
    log,
  });
}

import { seedSignInActive, type Config } from "./config";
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
  // Say loudly when the staging seeded sign-in is on (decision 44), and when it is set but does nothing.
  if (seedSignInActive(config)) log.warn("STAGING_SEED_SIGNIN is on: any phone number signs in with no code (staging test accounts)", {});
  else if (config.stagingSeedSignIn) log.warn("STAGING_SEED_SIGNIN is ignored: it only works when TONIGHTLY_ENV is staging", { env: config.env });
  if (config.testerCodes) log.info("TESTER_CODES is on: only a live invite code signs anyone in; every other sign-in is closed", {});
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

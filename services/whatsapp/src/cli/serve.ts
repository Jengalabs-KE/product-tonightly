#!/usr/bin/env node
/**
 * Runs the gateway as an HTTP service. Needs the environment variables in .env.example
 * (real Meta keys, which do not exist yet). Until the Huddle engine, agents service and
 * discovery queue adapters land, their in-memory mocks are used and a warning is printed.
 */
import { loadConfig } from '../config.js';
import { Gateway } from '../gateway.js';
import { createHttpServer } from '../server/http.js';
import { consoleLogger } from '../util/logger.js';

const cfg = loadConfig();
const logger = consoleLogger('info');
const gw = new Gateway(cfg, { logger });
logger.warn('startup.mock_clients', { note: 'Huddle, Tilly and discovery clients are in-memory mocks until their adapters are wired' });

const host = process.env.HOST ?? '127.0.0.1';
const server = createHttpServer(gw);
server.listen(cfg.port, host, () => logger.info('startup.listening', { host, port: cfg.port, pid: process.pid }));

const timer = setInterval(() => {
  gw.tick().catch((e) => logger.error('tick.failed', { error: (e as Error).message }));
}, 60_000);

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => {
    clearInterval(timer);
    server.close(() => process.exit(0));
  });
}

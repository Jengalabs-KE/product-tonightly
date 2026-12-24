import { randomBytes } from 'node:crypto';
import { type GatewayConfig, testConfig } from '../config.js';

/** Settings for one run of the simulator (fake transport, memory only): the two keys are made fresh each time and kept nowhere. */
export function simConfig(overrides: Partial<GatewayConfig> = {}): GatewayConfig {
  return { ...testConfig(), phoneHashPepper: randomBytes(32).toString('hex'), contactVaultKey: randomBytes(32).toString('hex'), ...overrides };
}

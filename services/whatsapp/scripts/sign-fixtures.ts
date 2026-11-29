// Writes test/fixtures/webhooks/signatures.json: the X-Hub-Signature-256 header Meta would
// send for each fixture body, signed with the test app secret from testConfig().
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { testConfig } from '../src/config.js';
import { signBody } from '../src/webhook/verify.js';

const dir = join(import.meta.dirname, '..', 'test', 'fixtures', 'webhooks');
const out: Record<string, string> = {};
for (const file of readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'signatures.json').sort()) {
  out[file] = signBody(readFileSync(join(dir, file)), testConfig().appSecret);
}
writeFileSync(join(dir, 'signatures.json'), JSON.stringify(out, null, 2) + '\n');
console.log(`signed ${Object.keys(out).length} fixtures`);

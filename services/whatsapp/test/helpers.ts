import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = join(import.meta.dirname, 'fixtures', 'webhooks');

/** Raw body bytes exactly as stored, plus the signature header Meta would send. */
export function fixture(name: string): { raw: string; signature: string; json: unknown } {
  const raw = readFileSync(join(dir, `${name}.json`), 'utf8');
  const sigs = JSON.parse(readFileSync(join(dir, 'signatures.json'), 'utf8')) as Record<string, string>;
  const signature = sigs[`${name}.json`];
  if (!signature) throw new Error(`no signature for ${name}; run npm run fixtures:sign`);
  return { raw, signature, json: JSON.parse(raw) };
}

export const GUEST = '15550100001';
export const GUEST2 = '15550100002';
export const VENUE = '15550100900';

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TEMPLATES } from '../src/templates/catalogue.js';
import { packJson, packMarkdown, WHEN, WHY } from '../src/templates/pack.js';

const dir = join(import.meta.dirname, '..', 'meta');

describe('template pack for Meta', () => {
  it('the committed files match the catalogue (run pnpm templates:pack after a change)', () => {
    expect(readFileSync(join(dir, 'templates.json'), 'utf8')).toBe(packJson());
    expect(readFileSync(join(dir, 'TEMPLATES.md'), 'utf8')).toBe(packMarkdown());
  });
  it('every template says why it is its category and who gets it', () => {
    for (const name of Object.keys(TEMPLATES)) {
      expect(WHY[name as keyof typeof WHY]).toBeTruthy();
      expect(WHEN[name as keyof typeof WHEN]).toBeTruthy();
    }
  });
  it('every sample renders, and venue templates say they are from an AI', () => {
    for (const t of Object.values(TEMPLATES)) {
      if (t.audience === 'venue') expect(t.body).toMatch(/\(AI\)/);
      expect(t.example).toHaveLength(t.params.length);
    }
  });
});

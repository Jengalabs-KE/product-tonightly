// Writes the template pack the founder submits to Meta (WhatsApp Manager, or the API):
//   meta/templates.json  one "create message template" body per template
//   meta/TEMPLATES.md    the same in plain English: name, category, who gets it, wording, sample, why
// Run after any change to src/templates/catalogue.ts:  pnpm templates:pack
// test/template-pack.test.ts fails if the files are out of date.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { packJson, packMarkdown } from '../src/templates/pack.js';

const dir = join(import.meta.dirname, '..', 'meta');
writeFileSync(join(dir, 'templates.json'), packJson());
writeFileSync(join(dir, 'TEMPLATES.md'), packMarkdown());
process.stdout.write('wrote meta/templates.json and meta/TEMPLATES.md\n');

// Writes the venue template pack into meta/. Run from services/whatsapp:  pnpm exec tsx src/venue/write-pack.ts
// Writes two files. Sends nothing.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { venuePackJson, venuePackMarkdown } from './pack.js';

const dir = join(import.meta.dirname, '..', '..', 'meta');
writeFileSync(join(dir, 'venue-templates.json'), venuePackJson());
writeFileSync(join(dir, 'VENUE-TEMPLATES.md'), venuePackMarkdown());
process.stdout.write('wrote meta/venue-templates.json and meta/VENUE-TEMPLATES.md\n');

// The community rules and the takedown policy: built pages that say the drafts in docs/legal, word for word.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const site = join(dirname(fileURLToPath(import.meta.url)), '..');
let out = '';
const read = (p: string) => readFileSync(join(out, p), 'utf8');
const squeeze = (s: string) => s.replace(/\s+/g, ' ').trim();

before(() => {
  out = mkdtempSync(join(tmpdir(), 'plansy-legal-'));
  const build = spawnSync(process.execPath, [join(site, 'node_modules/astro/astro.js'), 'build', '--outDir', out], {
    cwd: site, encoding: 'utf8', env: { ...process.env, PUBLIC_CONTACT_EMAIL: '', PUBLIC_STORE: 'none' }, timeout: 240_000,
  });
  assert.equal(build.status, 0, `astro build failed:\n${build.stdout}\n${build.stderr}`);
});
after(() => {
  if (out) rmSync(out, { recursive: true, force: true });
});

const PAGES = [
  ['community-rules', '04-community-rules.md', 'Plansy community rules'],
  ['takedown-policy', '05-takedown-policy.md', 'Plansy takedown and correction policy'],
] as const;

for (const [slug, file, title] of PAGES) {
  const doc = readFileSync(join(site, '../../docs/legal', file), 'utf8');
  const part = doc.slice(doc.indexOf(`## ${title}`)).split(/^---$/m)[0]!;

  test(`/${slug}/ says the words of docs/legal/${file}, line by line`, () => {
    const lines = part.split('\n')
      .flatMap((l) => (l.startsWith('|') ? (/^\|[\s:|-]+\|$/.test(l) ? [] : l.slice(1, -1).split('|')) : [l.replace(/^(#+|-) /, '')]))
      .map((l) => squeeze(l.replace(/`/g, ''))).filter(Boolean);
    assert.ok(lines.length > 20);
    const html = read(`${slug}/index.html`);
    const blocks = html.slice(html.indexOf('<h1'), html.indexOf('</main>'))
      .replace(/<div[^>]*data-draft-notice[\s\S]*?<\/div>/, '')
      .split(/<\/(?:h1|h2|p|li|th|td)>/)
      .map((b) => squeeze(b.replace(/<\/?(b|strong)(\s[^>]*)?>/g, '**').replace(/<[^>]+>/g, '')
        .replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&')))
      .filter(Boolean);
    assert.deepEqual(blocks, lines);
  });

  test(`/${slug}/ says Draft while its document has open marks, and is in the sitemap`, () => {
    const notice = read(`${slug}/index.html`).match(/<div[^>]*data-draft-notice[\s\S]*?<\/div>/)?.[0] ?? '';
    const open = /^> \*\*Draft/m.test(doc) || /\[[^\]]+\]/.test(part.replace(/\*\*Version:\*\* \[[^\]]+\]/, ''));
    assert.equal(/\bDraft\b/.test(notice), open);
    assert.match(read('sitemap.xml'), new RegExp(`<loc>https?://[^<]+/${slug}/</loc>`));
  });
}

test('the terms page links to both, and the rules link to the takedown policy', () => {
  assert.match(read('terms/index.html'), /<a href="\/community-rules\/"/);
  assert.match(read('terms/index.html'), /<a href="\/takedown-policy\/"/);
  assert.match(read('community-rules/index.html'), /<a href="\/takedown-policy\/"/);
});

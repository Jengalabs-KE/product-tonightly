// Accessibility check with axe-core (WCAG 2.1 A and AA) on every page: phone and desktop, light and dark.
// Run with a server up (npm run preview), then: node tests/e2e/a11y.e2e.mjs
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const axe = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const base = process.env.BASE_URL || 'http://localhost:5184';
const pages = ['/', '/venues/', '/organisers/', '/takedown/', '/privacy/', '/privacy/app/', '/thanks/', '/thanks/not-sent/', '/404/'];
const browser = await chromium.launch();
let problems = 0;
for (const colorScheme of ['light', 'dark']) {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    const ctx = await browser.newContext({ colorScheme, viewport, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    for (const p of pages) {
      await page.goto(base + p, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
      await page.addScriptTag({ content: axe });
      const res = await page.evaluate(() => window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } }));
      for (const v of res.violations) {
        problems++;
        console.log(`${colorScheme} ${viewport.width} ${p} [${v.impact}] ${v.id}: ${v.help}`);
        for (const n of v.nodes.slice(0, 4)) console.log(`   ${n.target.join(' ')} :: ${n.failureSummary?.split('\n')[1]?.trim() ?? ''}`);
      }
    }
    await ctx.close();
  }
}
await browser.close();
console.log(problems ? `${problems} problem(s)` : 'No WCAG A/AA problems found.');
process.exit(problems ? 1 : 0);

// Screenshots of the site on a phone and a desktop, light and dark, into shots/.
// Start a server first (npm run dev, or npm run build && npm run preview), then: npm run shots
// Optional: BASE_URL=http://localhost:5184 PAGES="/,/venues/" npm run shots
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const base = process.env.BASE_URL || 'http://localhost:5184';
const pages = (process.env.PAGES || '/,/venues/,/organisers/,/takedown/,/privacy/').split(',');
const only = process.env.ONLY; // e.g. "mobile" or "desktop-dark"
mkdirSync('shots', { recursive: true });

const views = [
  { name: 'mobile', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  { name: 'desktop', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
];
const schemes = (process.env.SCHEMES || 'light,dark').split(',');

const browser = await chromium.launch();
for (const v of views) {
  for (const scheme of schemes) {
    const tag = scheme === 'light' ? v.name : `${v.name}-dark`;
    if (only && only !== tag) continue;
    const ctx = await browser.newContext({ ...v, colorScheme: scheme, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    for (const p of pages) {
      await page.goto(base + p, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      const slug = p === '/' ? 'home' : p.replace(/\//g, '');
      await page.screenshot({ path: `shots/${slug}-${tag}.png`, fullPage: true, scale: 'css' });
      if (p === '/') await page.screenshot({ path: `shots/${slug}-${tag}-top.png` });
      console.log(`shots/${slug}-${tag}.png`);
    }
    await ctx.close();
  }
}
await browser.close();

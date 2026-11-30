// Builds the share card, favicons and app icons from brand/v2/logo/ (LOGO.md: export PNGs at build time,
// do not store them). Also copies the logo SVGs the pages inline. Output is git-ignored.
// Run: npm run assets (runs automatically before dev and build).
import { mkdirSync, readFileSync, copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import sharp from 'sharp';
import satori from 'satori';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const logo = resolve(root, '../../brand/v2/logo');
const pub = resolve(root, 'public/generated');
const gen = resolve(root, 'src/generated/brand');
mkdirSync(pub, { recursive: true });
mkdirSync(gen, { recursive: true });

// 1. Logo SVGs the pages inline.
for (const f of ['plansy-wordmark.svg', 'plansy-wordmark-dark.svg', 'plansy-mark.svg', 'plansy-mark-dark.svg', 'plansy-icon-rounded.svg']) {
  copyFileSync(resolve(logo, f), resolve(gen, f));
}

// 2. Favicons and app icons.
const icon = readFileSync(resolve(logo, 'plansy-icon.svg'));
const iconRounded = readFileSync(resolve(logo, 'plansy-icon-rounded.svg'));
copyFileSync(resolve(logo, 'plansy-icon-rounded.svg'), resolve(pub, 'favicon.svg'));
const png = (buf, size, name) => sharp(buf, { density: 300 }).resize(size, size).png({ compressionLevel: 9 }).toFile(resolve(pub, name));
await Promise.all([
  png(iconRounded, 32, 'favicon-32.png'),
  png(icon, 180, 'apple-touch-icon.png'), // iOS applies its own mask: full-bleed square
  png(icon, 192, 'icon-192.png'),
  png(icon, 512, 'icon-512.png'),
]);

// 3. Open Graph share card, 1200 x 630, in the site's playful style: Cobalt field, white headline,
// a sticker label and a phone showing the vote. Colours are the v2 tokens; the display face is
// Figtree (OFL). The card tool cannot read the site's variable woff2, so two static weights sit in scripts/fonts.
const figtree = (w) => readFileSync(resolve(root, `scripts/fonts/figtree-latin-${w}-normal.woff`));
const fonts = [
  { name: 'Figtree', data: figtree(800), weight: 800, style: 'normal' },
  { name: 'Figtree', data: figtree(500), weight: 500, style: 'normal' },
];
const dataUri = (buf) => `data:image/svg+xml;base64,${Buffer.from(buf).toString('base64')}`;
const wordmarkWhite = readFileSync(resolve(logo, 'plansy-wordmark-mono-white.svg'));
const h = (type, style, children) => ({ type, props: { style, children } });
const row = (children, style = {}) => h('div', { display: 'flex', alignItems: 'center', ...style }, children);
const btn = (label, bg, fg) => h('div', { display: 'flex', flex: 1, justifyContent: 'center', padding: '12px 0', borderRadius: 40, background: bg, color: fg, fontSize: 22, fontWeight: 800 }, label);

const phone = h('div', {
  display: 'flex', flexDirection: 'column', width: 340, height: 470, padding: 12, borderRadius: 56, background: '#17181C',
  transform: 'rotate(5deg)', boxShadow: '0 30px 60px rgba(0,0,0,0.35)',
}, [
  h('div', { display: 'flex', flexDirection: 'column', flex: 1, borderRadius: 46, background: '#F5F6F8', padding: '58px 22px 22px' }, [
    h('div', { fontSize: 18, color: '#676A72', fontWeight: 500 }, "Amani's crew"),
    h('div', { fontSize: 38, fontWeight: 800, color: '#17181C', letterSpacing: -1.5, marginBottom: 18 }, 'Friday dinner'),
    h('div', { display: 'flex', flexDirection: 'column', padding: 16, borderRadius: 22, background: '#FFFFFF', border: '1px solid #E1E3E8' }, [
      h('div', { fontSize: 24, fontWeight: 800, color: '#17181C', marginBottom: 12 }, 'Saffron Yard'),
      h('div', { display: 'flex', height: 10, borderRadius: 10, background: '#ECEDF1', marginBottom: 14 }, [h('div', { width: '78%', height: 10, borderRadius: 10, background: '#1A7F46' }, '')]),
      row([btn('In', '#1A7F46', '#FFFFFF'), btn('Maybe', '#F5EAFC', '#8230BD'), btn('Pass', '#ECEDF1', '#474A51')], { gap: 8 }),
    ]),
    h('div', { display: 'flex', justifyContent: 'center', marginTop: 'auto', padding: '16px 0', borderRadius: 40, background: '#2457F5', color: '#FFFFFF', fontSize: 24, fontWeight: 800 }, 'Lock my votes'),
  ]),
]);

const card = h('div', {
  width: 1200, height: 630, display: 'flex', flexDirection: 'row', alignItems: 'center', padding: '0 72px',
  background: '#2457F5', color: '#FFFFFF', fontFamily: 'Figtree', overflow: 'hidden',
}, [
  h('div', { display: 'flex', flexDirection: 'column', justifyContent: 'space-between', height: 480, width: 700, flexShrink: 0 }, [
    { type: 'img', props: { src: dataUri(wordmarkWhite), width: 220, height: 83 } },
    h('div', { display: 'flex', flexDirection: 'column' }, [
      h('div', { fontWeight: 800, fontSize: 112, letterSpacing: -5, lineHeight: 0.95 }, "Everyone's in."),
      h('div', { marginTop: 22, fontSize: 34, fontWeight: 500, lineHeight: 1.3, maxWidth: 600 }, 'Pitch a spot, vote with your crew, and Tilly books it.'),
    ]),
    h('div', { display: 'flex', alignSelf: 'flex-start', padding: '10px 24px', borderRadius: 40, background: '#FFFFFF', color: '#17181C', border: '3px solid #17181C', fontSize: 26, fontWeight: 800, transform: 'rotate(-2deg)' }, 'Coming to Nairobi first'),
  ]),
  h('div', { display: 'flex', width: 380, height: 630, justifyContent: 'center', alignItems: 'flex-end', paddingBottom: 0, marginTop: 120 }, [phone]),
]);
const svg = await satori(card, { width: 1200, height: 630, fonts });
await sharp(Buffer.from(svg), { density: 144 }).resize(1200, 630).png({ compressionLevel: 9 }).toFile(resolve(pub, 'og.png'));
console.log('Assets written to public/generated and src/generated');

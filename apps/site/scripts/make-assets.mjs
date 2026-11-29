// Builds the share card, favicons and app icons from brand/logo/ (LOGO.md: export PNGs at build time,
// do not store them). Also copies the logo SVGs the pages inline. Output is git-ignored.
// Run: npm run assets (runs automatically before dev and build).
import { mkdirSync, readFileSync, copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import sharp from 'sharp';
import satori from 'satori';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const logo = resolve(root, '../../brand/logo');
const pub = resolve(root, 'public/generated');
const gen = resolve(root, 'src/generated/brand');
mkdirSync(pub, { recursive: true });
mkdirSync(gen, { recursive: true });

// 1. Logo SVGs the pages inline.
for (const f of ['tonightly-wordmark.svg', 'tonightly-wordmark-dark.svg', 'tonightly-mark.svg', 'tonightly-mark-dark.svg', 'tonightly-icon-rounded.svg']) {
  copyFileSync(resolve(logo, f), resolve(gen, f));
}

// 2. Favicons and app icons.
const icon = readFileSync(resolve(logo, 'tonightly-icon.svg'));
const iconRounded = readFileSync(resolve(logo, 'tonightly-icon-rounded.svg'));
copyFileSync(resolve(logo, 'tonightly-icon-rounded.svg'), resolve(pub, 'favicon.svg'));
const png = (buf, size, name) => sharp(buf, { density: 300 }).resize(size, size).png({ compressionLevel: 9 }).toFile(resolve(pub, name));
await Promise.all([
  png(iconRounded, 32, 'favicon-32.png'),
  png(icon, 180, 'apple-touch-icon.png'), // iOS applies its own mask: full-bleed square
  png(icon, 192, 'icon-192.png'),
  png(icon, 512, 'icon-512.png'),
]);

// 3. Open Graph share card, 1200 x 630.
const font = (pkg, file) => readFileSync(resolve(root, 'node_modules/@fontsource', pkg, 'files', file));
const fonts = [
  { name: 'Bricolage', data: font('bricolage-grotesque', 'bricolage-grotesque-latin-800-normal.woff'), weight: 800, style: 'normal' },
  { name: 'Jakarta', data: font('plus-jakarta-sans', 'plus-jakarta-sans-latin-500-normal.woff'), weight: 500, style: 'normal' },
  { name: 'Jakarta', data: font('plus-jakarta-sans', 'plus-jakarta-sans-latin-700-normal.woff'), weight: 700, style: 'normal' },
];
const dataUri = (buf) => `data:image/svg+xml;base64,${Buffer.from(buf).toString('base64')}`;
const wordmarkDark = readFileSync(resolve(logo, 'tonightly-wordmark-dark.svg'));
const markDark = readFileSync(resolve(logo, 'tonightly-mark-dark.svg'));
const h = (type, style, children) => ({ type, props: { style, children } });

const card = h('div', {
  width: 1200, height: 630, display: 'flex', flexDirection: 'row', alignItems: 'center',
  padding: '0 72px', background: 'linear-gradient(135deg, #2A2140 0%, #4A2A90 100%)', color: '#FAF7F2', fontFamily: 'Jakarta',
}, [
  h('div', { display: 'flex', flexDirection: 'column', justifyContent: 'space-between', height: 502, width: 720, flexShrink: 0 }, [
    { type: 'img', props: { src: dataUri(wordmarkDark), width: 300, height: 61 } },
    h('div', { display: 'flex', flexDirection: 'column' }, [
      h('div', { fontFamily: 'Bricolage', fontWeight: 800, fontSize: 96, letterSpacing: -3, lineHeight: 1 }, 'Tonight, sorted.'),
      h('div', { marginTop: 24, fontSize: 34, fontWeight: 500, color: '#E9E3FF', lineHeight: 1.3, maxWidth: 600 }, 'Suggest a spot, vote with your crew, and Tilly books it.'),
    ]),
    h('div', { display: 'flex', fontSize: 26, fontWeight: 700, color: '#FFB54F' }, 'Coming to Nairobi first · Join the waitlist'),
  ]),
  h('div', { display: 'flex', width: 336, height: 502, justifyContent: 'flex-end', alignItems: 'center' }, [
    { type: 'img', props: { src: dataUri(markDark), width: 300, height: 300 } },
  ]),
]);
const svg = await satori(card, { width: 1200, height: 630, fonts });
await sharp(Buffer.from(svg), { density: 144 }).resize(1200, 630).png({ compressionLevel: 9 }).toFile(resolve(pub, 'og.png'));
console.log('Assets written to public/generated and src/generated');

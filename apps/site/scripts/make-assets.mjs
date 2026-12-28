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

// The brand's display face (brand/v2): Figtree, served from this site with its licence.
const figtree = resolve(root, '../../brand/social/src/fonts');
copyFileSync(resolve(figtree, 'figtree-latin-wght-normal.woff2'), resolve(pub, 'figtree.woff2'));
copyFileSync(resolve(figtree, 'OFL-Figtree.txt'), resolve(pub, 'OFL-Figtree.txt'));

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

// 3. Open Graph share card, 1200 x 630, on the v2 night band (Grey 950) with the dark wordmark.
// The v2 display face is Figtree, which is not installed here; the card uses Plus Jakarta Sans until it is.
const font = (pkg, file) => readFileSync(resolve(root, 'node_modules/@fontsource', pkg, 'files', file));
const fonts = [
  { name: 'Jakarta', data: font('plus-jakarta-sans', 'plus-jakarta-sans-latin-800-normal.woff'), weight: 800, style: 'normal' },
  { name: 'Jakarta', data: font('plus-jakarta-sans', 'plus-jakarta-sans-latin-500-normal.woff'), weight: 500, style: 'normal' },
  { name: 'Jakarta', data: font('plus-jakarta-sans', 'plus-jakarta-sans-latin-700-normal.woff'), weight: 700, style: 'normal' },
];
const dataUri = (buf) => `data:image/svg+xml;base64,${Buffer.from(buf).toString('base64')}`;
const wordmarkDark = readFileSync(resolve(logo, 'plansy-wordmark-dark.svg'));
const markDark = readFileSync(resolve(logo, 'plansy-mark-dark.svg'));
const h = (type, style, children) => ({ type, props: { style, children } });

const card = h('div', {
  width: 1200, height: 630, display: 'flex', flexDirection: 'row', alignItems: 'center',
  padding: '0 72px', background: 'linear-gradient(135deg, #2A2C32 0%, #17181C 100%)', color: '#F3F4F6', fontFamily: 'Jakarta',
}, [
  h('div', { display: 'flex', flexDirection: 'column', justifyContent: 'space-between', height: 502, width: 720, flexShrink: 0 }, [
    { type: 'img', props: { src: dataUri(wordmarkDark), width: 264, height: 100 } },
    h('div', { display: 'flex', flexDirection: 'column' }, [
      h('div', { fontFamily: 'Jakarta', fontWeight: 800, fontSize: 104, letterSpacing: -3, lineHeight: 1 }, "Everyone's in."),
      h('div', { marginTop: 24, fontSize: 34, fontWeight: 500, color: '#D3D6DC', lineHeight: 1.3, maxWidth: 620 }, 'From maybe to it\'s on. One link and a quick vote.'),
    ]),
    h('div', { display: 'flex', fontSize: 26, fontWeight: 700, color: '#93B2FF' }, 'Nairobi first · Join the waiting list'),
  ]),
  h('div', { display: 'flex', width: 336, height: 502, justifyContent: 'flex-end', alignItems: 'center' }, [
    { type: 'img', props: { src: dataUri(markDark), width: 213, height: 300 } },
  ]),
]);
const svg = await satori(card, { width: 1200, height: 630, fonts });
await sharp(Buffer.from(svg), { density: 144 }).resize(1200, 630).png({ compressionLevel: 9 }).toFile(resolve(pub, 'og.png'));
console.log('Assets written to public/generated and src/generated');

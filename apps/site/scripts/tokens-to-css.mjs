// Copies the brand tokens (brand/v2/tokens.json, the Plansy v2 brand) into CSS variables for the site.
// The site keeps its own copy until the shared tokens package (B01) lands; then switch to it.
// Run: npm run tokens
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const src = resolve(here, '../../../brand/v2/tokens.json');
const out = resolve(here, '../src/styles/tokens.css');
const t = JSON.parse(readFileSync(src, 'utf8'));

const lookup = (path) => path.split('.').reduce((o, k) => o?.[k], t);
const val = (v) => {
  const m = typeof v === 'string' && v.match(/^\{(.+)\}$/);
  return m ? val(lookup(m[1]).$value) : v;
};
const tokensIn = (group) => Object.entries(group).filter(([k, v]) => !k.startsWith('$') && v && typeof v === 'object' && '$value' in v);

const lines = [];
const push = (name, v) => lines.push(`  --${name}: ${v};`);

for (const g of ['brand', 'neutral', 'status']) for (const [k, v] of tokensIn(t.color[g])) push(`c-${k}`, val(v.$value));
for (const [k, v] of tokensIn(t.color.gradient)) {
  const stops = val(v.$value).map((s) => `${s.color} ${s.position * 100}%`).join(', ');
  push(`grad-${k}`, `linear-gradient(${k === 'moon' ? '180deg' : '135deg'}, ${stops})`);
}
for (const [k, v] of tokensIn(t.space)) push(`space-${k}`, `${v.$value}px`);
for (const [k, v] of tokensIn(t.radius)) push(`radius-${k}`, `${v.$value}px`);
for (const [k, v] of tokensIn(t.shadow)) {
  if (k === 'dark-note') continue;
  const s = v.$value;
  push(`shadow-${k}`, `${s.offsetX}px ${s.offsetY}px ${s.blur}px ${s.spread}px ${s.color}`);
}
for (const [k, v] of tokensIn(t.motion.duration)) push(`dur-${k}`, v.$value);
for (const [k, v] of tokensIn(t.motion.easing)) push(`ease-${k}`, `cubic-bezier(${v.$value.join(', ')})`);
const fam = (a) => a.map((f) => (f.includes(' ') ? `'${f}'` : f)).join(', ');
// v2: Figtree for display (used when installed; otherwise the system face), the system face for body text.
push('font-display', fam(t.font.family.display.$value));
push('font-body', fam(t.font.family.body.$value));
push('font-mono', fam(t.font.family.mono.$value));
for (const [k, v] of tokensIn(t.typography)) {
  const ty = v.$value;
  push(`type-${k}-size`, `${ty.fontSize / 16}rem`);
  push(`type-${k}-lh`, `${(ty.lineHeight / ty.fontSize).toFixed(3)}`);
  push(`type-${k}-weight`, `${ty.fontWeight}`);
  push(`type-${k}-track`, `${(ty.letterSpacing / ty.fontSize).toFixed(4)}em`);
}

const theme = (name) => tokensIn(t.theme[name]).map(([k, v]) => `  --${k}: ${val(v.$value)};`).join('\n');

const css = `/* Generated from brand/v2/tokens.json by scripts/tokens-to-css.mjs. Do not edit by hand. */
:root {
${lines.join('\n')}
}

/* Semantic theme: light. .theme-base resets it inside coloured bands (for example a form on the night band). */
:root, .theme-base {
${theme('light')}
}

/* Semantic theme: dark. Follows the device setting unless the header button chose light
   (data-theme="light" on <html>); data-theme="dark" turns it on whatever the device says. */
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]), :root:not([data-theme="light"]) .theme-base {
${theme('dark').replace(/^/gm, '  ')}
  }
}
:root[data-theme="dark"], :root[data-theme="dark"] .theme-base {
${theme('dark')}
}
`;
writeFileSync(out, css);
console.log(`Wrote ${out}`);

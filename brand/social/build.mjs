#!/usr/bin/env node
// Makes every Plansy social picture again from the brand files, then checks them.
//
//   node brand/social/build.mjs            all pictures, the caption page and the checks
//   node brand/social/build.mjs --only p07 only files whose path contains "p07" (no checks)
//   node brand/social/build.mjs --make --template statement --ground cobalt --format post \
//        --headline "Your words" --out /tmp/new.jpg       one new picture from a template
//
// Needs Node 22, Python 3.11 and a Chromium that Playwright can start. Posts nothing.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { cpus } from "node:os";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { REPO, css } from "./src/theme.mjs";
import { makePanels } from "./src/panels.mjs";
import * as T from "./src/templates.mjs";

const { values: arg } = parseArgs({ options: { only: { type: "string" }, make: { type: "boolean" }, template: { type: "string", default: "statement" }, ground: { type: "string", default: "cobalt" }, format: { type: "string", default: "post" }, headline: { type: "string" }, panel: { type: "string" }, out: { type: "string" } } });
const read = (p) => JSON.parse(readFileSync(join(REPO, p), "utf8"));
const { posts, made_up } = read("docs/marketing/posts/posts.json");
const pack = read("brand/pack.json");
const social = read("brand/social/covers.json");
const panels = makePanels(made_up);

function draw(x) {
  if (!T.GROUNDS.includes(x.ground)) throw new Error(`ground must be one of ${T.GROUNDS}`);
  if (x.template === "panel") {
    if (!panels[x.panel]) throw new Error(`panel must be one of ${Object.keys(panels)}`);
    return T.panel({ ...x, panelHtml: panels[x.panel]() });
  }
  if (!["statement", "cover", "blank"].includes(x.template)) throw new Error(`No template ${x.template}`);
  return T[x.template](x);
}

const jobs = [];
const add = (file, html, w, h, alt, kind) => jobs.push({ file, html, w, h, alt: alt.replace(/\n/g, " "), kind });
if (arg.make) {
  if (!arg.headline || !arg.out) throw new Error("--make needs --headline and --out");
  const f = T.FORMATS[arg.template === "cover" ? "cover" : arg.format];
  add(arg.out, draw(arg), f.w, f.h, arg.headline, "one-off");
} else {
  for (const [name, size] of [["tiktok", 720], ["instagram", 1080], ["youtube", 800]])
    add(`brand/social/profile/${name}-profile-${size}.png`, T.avatar({ size }), size, size, "Plansy app icon: a white p shaped like a chat bubble on blue.", "profile");
  add("brand/social/covers/youtube-banner-2560x1440.jpg", T.banner({ tagline: pack.voice.signature_line, line: pack.voice.second_line }), 2560, 1440, `Plansy logo in white on blue, with the words ${pack.voice.signature_line} ${pack.voice.second_line}`, "banner");
  add("brand/social/covers/youtube-thumbnail-main-1280x720.jpg", T.thumbnail({ headline: social.videos[0].headline }), 1280, 720, `White words on Plansy blue: ${social.videos[0].headline}`, "thumbnail");
  for (const v of social.videos) add(`brand/social/covers/video-${v.id.toLowerCase()}-cover-1080x1920.jpg`, T.cover(v), 1080, 1920, `Plansy logo and the words: ${v.headline}`, "video cover");
  for (const ground of T.GROUNDS) for (const format of ["post", "story"]) {
    const f = T.FORMATS[format];
    add(`brand/social/templates/${format}-${ground}-${f.w}x${f.h}.png`, T.blank({ format, ground }), f.w, f.h, `Empty ${format} background with the Plansy logo at the top left.`, "template");
  }
  for (const p of posts) p.cards.forEach((card, i) => {
    for (const format of ["post", "story"]) {
      const f = T.FORMATS[format];
      add(`docs/marketing/posts/${p.slug}/${format}-${i + 1}.jpg`, draw({ ...card, format }), f.w, f.h, card.alt, format);
    }
  });
}
const todo = arg.only ? jobs.filter((j) => j.file.includes(arg.only)) : jobs;
if (!todo.length) throw new Error("Nothing matches --only");

const require = createRequire(import.meta.url);
let chromium;
for (const name of ["playwright", "playwright-core"]) { try { ({ chromium } = require(name)); break; } catch { /* try the next */ } }
if (!chromium) throw new Error("Playwright is missing. Run: pnpm install");
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});

/** Runs in the page: anything cut off, outside the safe space or too small to read on a phone. */
function inspect({ safe, minFont }) {
  const out = [], root = document.body.firstElementChild, b = root.getBoundingClientRect();
  const mid = root.querySelector("[data-safe]")?.getBoundingClientRect();
  const s = mid ? { l: mid.left, t: mid.top, r: mid.right, b: mid.bottom } : { l: b.left + safe.side, t: b.top + safe.top, r: b.right - safe.side, b: b.bottom - safe.bottom };
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, (n) => (n.data.trim() && !n.parentElement.closest("svg") ? 1 : 2));
  const boxes = [];
  while (walk.nextNode()) {
    const n = walk.currentNode, r = document.createRange(); r.selectNodeContents(n);
    const q = r.getBoundingClientRect(), text = n.data.trim().slice(0, 40);
    if (q.left < s.l - 2 || q.right > s.r + 2 || q.top < s.t - 2 || q.bottom > s.b + 2) out.push(`"${text}" is outside the safe space`);
    let zoom = 1; for (let e = n.parentElement; e; e = e.parentElement) zoom *= Number(getComputedStyle(e).zoom) || 1;
    const px = parseFloat(getComputedStyle(n.parentElement).fontSize) * zoom;
    if (px < minFont) out.push(`"${text}" is ${px.toFixed(0)} px, under ${minFont}`);
  }
  // Headline, panel and note must not touch.
  for (const sel of [".wordmark", ".headline", ".panel", ".note"]) { const e = root.querySelector(sel); if (e) boxes.push([sel, e.getBoundingClientRect()]); }
  for (let i = 1; i < boxes.length; i++) if (!mid && boxes[i][1].top < boxes[i - 1][1].bottom + 24) out.push(`${boxes[i][0]} touches ${boxes[i - 1][0]}`);
  return { problems: out, words: root.innerText.replace(/\s+/g, " ").trim() };
}

const made = new Map(), problems = [];
const queue = [...todo];
await Promise.all(Array.from({ length: Math.min(4, cpus().length) }, async () => {
  const page = await browser.newPage();
  for (let j; (j = queue.shift()); ) {
    await page.setViewportSize({ width: j.w, height: j.h });
    await page.setContent(`<!doctype html><style>${css}</style><body>${j.html}</body>`);
    await page.evaluate(() => document.fonts.ready);
    let words = "";
    if (j.kind !== "profile" && j.kind !== "template") {
      const f = j.kind === "thumbnail" ? { side: 60, top: 50, bottom: 50 } : j.kind === "video cover" || arg.template === "cover" ? T.FORMATS.cover.safe : T.FORMATS[j.h === 1920 ? "story" : "post"].safe;
      const r = await page.evaluate(inspect, { safe: f, minFont: pack.limits.smallest_words_px });
      words = r.words; problems.push(...r.problems.map((p) => `${j.file}: ${p}`));
    }
    const path = arg.make ? j.file : join(REPO, j.file);
    mkdirSync(dirname(path), { recursive: true });
    await page.screenshot(j.file.endsWith(".png") ? { path } : { path, type: "jpeg", quality: 90 });
    made.set(j.file, { file: j.file, kind: j.kind, width: j.w, height: j.h, bytes: statSync(path).size, alt: j.alt, words });
  }
}));
await browser.close();
if (problems.length) { console.error(problems.join("\n")); process.exit(1); }
console.log(`${made.size} pictures made, 0 layout problems`);

if (!arg.make && !arg.only) {
  writeFileSync(join(REPO, "brand/social/manifest.json"), JSON.stringify(jobs.map((j) => made.get(j.file)), null, 1) + "\n");
  const md = ["# The twelve picture posts", "", "Made by `node brand/social/build.mjs` from `posts.json`. Do not edit this page by hand. **Drafts: nothing is posted.** The app panels are drawings of the app's screens in its own words, not screenshots. People, places and amounts are made up.", ""];
  for (const p of posts) {
    md.push(`## ${p.id}. Week ${p.week}, ${p.slot}`, "", `**Caption:** ${p.caption}`, "");
    if (p.language_check === "needed") md.push("**Before use:** a Nairobi speaker checks the Swahili or Sheng.", "");
    p.cards.forEach((card, i) => md.push(`<img src="${p.slug}/post-${i + 1}.jpg" width="260" alt="${card.alt.replace(/"/g, "&quot;")}"> <img src="${p.slug}/story-${i + 1}.jpg" width="195" alt="The same card, story size">`, "", `Alternative text, card ${i + 1}: ${card.alt}`, ""));
  }
  writeFileSync(join(REPO, "docs/marketing/posts/POSTS.md"), md.join("\n"));
  execFileSync("python3", [join(REPO, "brand/social/check.py")], { stdio: "inherit" });
}

/** Turns a video from videos.mjs into frames: for each frame, exactly what the stage draws. */
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const FPS = 30;
const here = fileURLToPath(new URL(".", import.meta.url));
export const HOME = resolve(here, "..");
export const WORK = process.env.VIDEO_WORK ?? join(HOME, "build");
export const OUT = process.env.VIDEO_OUT ?? join(HOME, "out");

const inOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const out = (t) => 1 - (1 - t) ** 3;
const pop = (t) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
const clamp = (v) => Math.max(0, Math.min(1, v));

const clips = new Map();
function clip(name) {
  if (!clips.has(name)) {
    const dir = join(WORK, "clips", name);
    if (!existsSync(join(dir, "clip.json"))) throw new Error(`clip ${name} is not filmed yet: run marketing/videos/make.sh film`);
    clips.set(name, { ...JSON.parse(readFileSync(join(dir, "clip.json"), "utf8")), url: pathToFileURL(dir).href });
  }
  return clips.get(name);
}
function place(c, ref) {
  const [, mark, plus] = /^(\w+)([+-]\d+)?$/.exec(ref);
  if (!(mark in c.marks)) throw new Error(`no mark called ${mark}`);
  return c.marks[mark] + Number(plus ?? 0);
}
function yAt(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) { const [a, ya] = keys[i - 1]; const [b, yb] = keys[i]; return ya + (yb - ya) * inOut((t - a) / (b - a)); }
  return keys.at(-1)[1];
}

/** Which filmed frame a shot shows at `i`. Played at 0.8 to 1.5 times the filmed speed; a short clip holds its last picture. */
function filmed(s, i, n, warn) {
  const c = clip(s.clip);
  const from = place(c, s.from);
  const to = Math.min(place(c, s.to), c.frames.length) - 1;
  const speed = (to - from) / Math.max(1, n - 1);
  if (speed > 1.5 && i === 0) warn(`${s.clip} ${s.from} to ${s.to} plays ${speed.toFixed(2)} times too fast`);
  const at = Math.max(0, Math.min(to, from + Math.round(i * Math.max(0.8, speed))));
  const f = c.frames[at];
  // The finger fades in as it arrives and out as it leaves.
  let seen = 0;
  for (let k = -5; k <= 5; k++) seen += c.frames[Math.max(0, Math.min(c.frames.length - 1, at + k))].p ? 1 : 0;
  // Lifted once it has been still for a third of a second, so it never sits on the words.
  let still = 0;
  if (f.p && !f.p[3]) while (still < 16 && at - still > 0) { const q = c.frames[at - still - 1].p; if (!q || q[2] || q[0] !== f.p[0] || q[1] !== f.p[1]) break; still++; }
  const show = Math.min(1, (seen - 5) / 6, (16 - still) / 6);
  return { img: `${c.url}/${f.f}`, dot: f.p && show > 0 ? [f.p[0], f.p[1], f.p[2], show] : null };
}

/** @returns {{ frames: object[], cues: { from: number, to: number, text: string }[], warnings: string[], cuts: number[] }} */
export function timeline(video) {
  const frames = [];
  const cues = [];
  const warnings = [];
  const cuts = [];
  const warn = (m) => warnings.push(`${video.id}: ${m}`);
  const { scenes } = video;
  scenes.forEach((s, si) => {
    const n = Math.round(s.sec * FPS);
    const start = frames.length;
    cuts.push(start);
    const next = scenes[si + 1];
    const before = scenes[si - 1];
    if (s.kind === "title") {
      s.lines.forEach(([at, text], k) => cues.push({ from: start + Math.round(at * FPS), to: k + 1 < s.lines.length ? start + Math.round(s.lines[k + 1][0] * FPS) : start + n, text }));
      const y0 = next.y[0][1];
      for (let i = 0; i < n; i++) {
        const t = i / FPS;
        const left = (n - i) / FPS;
        // The phone looks in from below, then takes over as the words leave.
        const peek = 1960 - 540 * out(clamp((t - 0.35) / 0.6));
        const go = inOut(clamp(1 - left / 0.45));
        frames.push({
          phone: { y: Math.round(peek + (y0 - peek) * go), img: filmed(next, 0, Math.round(next.sec * FPS), () => undefined).img },
          title: { lines: s.lines.filter(([at]) => t >= at - 0.001).map(([at, text]) => ({ text, k: at === 0 ? 1 : pop(clamp((t - at + 1 / FPS) / 0.3)) })), up: Math.round(-160 * go), o: 1 - clamp(go * 2.2) },
        });
      }
      return;
    }
    cues.push({ from: start, to: start + n, text: s.words });
    if (s.kind === "end") {
      const old = frames.at(-1);
      for (let i = 0; i < n; i++) { const k = out(clamp(i / 10)); frames.push(k < 1 ? { ...old, end: { y: Math.round(1920 * (1 - k)), text: s.words } } : { end: { y: 0, text: s.words } }); }
      return;
    }
    const yFrom = before?.kind === "shot" ? yAt(before.y, before.sec) : s.y[0][1];
    const same = before?.kind === "shot" && before.clip === s.clip;
    const under = before?.kind === "shot" && !same ? frames.at(-1).phone.img : null;
    for (let i = 0; i < n; i++) {
      const t = i / FPS;
      const { img, dot } = filmed(s, i, n, warn);
      const settle = inOut(clamp(t / 0.4));
      const mix = under ? 1 - clamp((i + 1) / 7) : 0;
      frames.push({
        phone: { y: Math.round(yFrom + (yAt(s.y, t) - yFrom) * settle), img, dot, ...(mix > 0 ? { under, mix } : {}) },
        words: { text: s.words, k: si === 0 ? 1 : out(clamp((i + 2) / 8)) },
      });
    }
  });
  return { frames, cues, warnings, cuts };
}

const stamp = (f) => { const ms = Math.round((f * 1000) / FPS); const p = (v, n = 2) => String(v).padStart(n, "0"); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`; };
export const srt = (cues) => cues.map((c, i) => `${i + 1}\n${stamp(c.from)} --> ${stamp(c.to)}\n${c.text}\n`).join("\n");

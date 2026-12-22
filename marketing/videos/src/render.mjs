/**
 * Draws the videos and writes the finished files.
 *
 *   node marketing/videos/src/render.mjs              # all nine
 *   node marketing/videos/src/render.mjs v3 m         # those whose name starts so
 *
 * out/<id>.mp4 (1080 x 1920, H.264, no sound), captions/<id>.srt, covers/<id>.jpg, previews/<id>.mp4.
 */
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { launch } from "./browser.mjs";
import { FPS, HOME, OUT, WORK, srt, timeline } from "./timeline.mjs";
import { VIDEOS } from "./videos.mjs";

const asked = process.argv.slice(2);
const videos = VIDEOS.filter((v) => !asked.length || asked.some((a) => v.id.startsWith(a)));
if (!videos.length) throw new Error(`no such video. Videos: ${VIDEOS.map((v) => v.id).join(", ")}`);
const PARTS = join(WORK, "parts");
for (const d of [OUT, PARTS, ...["captions", "covers", "previews"].map((x) => join(HOME, x))]) mkdirSync(d, { recursive: true });
const COLOUR = ["-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv"];

const jobs = [];
const plans = new Map();
let faults = [];
for (const v of videos) {
  const t = timeline(v);
  faults.push(...t.warnings);
  plans.set(v.id, { ...t, parts: [] });
  // Cut into pieces of about eight seconds, so four can be drawn side by side.
  const n = Math.ceil(t.frames.length / 240);
  for (let i = 0; i < n; i++) {
    const file = join(PARTS, `${v.id}-${i}.mp4`);
    plans.get(v.id).parts.push(file);
    jobs.push({ v, file, frames: t.frames.slice(Math.round((i * t.frames.length) / n), Math.round(((i + 1) * t.frames.length) / n)) });
  }
}

const browser = await launch({ args: ["--allow-file-access-from-files"] });
const stage = async () => {
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await page.goto(new URL("./stage.html", import.meta.url).href);
  return page;
};
const draw = async (page, frame) => {
  await page.evaluate((f) => window.draw(f), frame);
  return page.screenshot({ type: "jpeg", quality: 96 });
};
const seenFault = new Set();
const worker = async () => {
  const page = await stage();
  for (let j = jobs.shift(); j; j = jobs.shift()) {
    const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-", "-vf", "scale=in_range=pc:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709,format=yuv420p", "-c:v", "libx264", "-preset", "fast", "-crf", "17", "-threads", "1", ...COLOUR, j.file], { stdio: ["pipe", "inherit", "inherit"] });
    const done = once(ff, "close");
    let key = "";
    let jpg = null;
    for (const f of j.frames) {
      const k = JSON.stringify(f);
      if (k !== key) {
        jpg = await draw(page, f);
        key = k;
        // Settled words only: words on their way in or out are meant to be moving.
        const still = (!f.words || f.words.k === 1) && (!f.title || (f.title.o === 1 && f.title.lines.every((l) => l.k === 1))) && (!f.end || f.end.y === 0);
        if (still) for (const x of await page.evaluate(() => window.faults())) if (!seenFault.has(`${j.v.id}${x}`)) { seenFault.add(`${j.v.id}${x}`); faults.push(`${j.v.id}: words outside the clear area: ${x}`); }
      }
      if (!ff.stdin.write(jpg)) await once(ff.stdin, "drain");
    }
    ff.stdin.end();
    const [code] = await done;
    if (code) throw new Error(`ffmpeg failed on ${j.file}`);
  }
};
const began = Date.now();
await Promise.all(Array.from({ length: Number(process.env.VIDEO_JOBS ?? 4) }, worker));

const page = await stage();
for (const v of videos) {
  const p = plans.get(v.id);
  const list = join(PARTS, `${v.id}.txt`);
  writeFileSync(list, p.parts.map((f) => `file '${f.replaceAll("'", "'\\''")}'`).join("\n"));
  const file = join(OUT, `${v.id}.mp4`);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", "-an", "-movflags", "+faststart", file]);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", file, "-vf", "scale=540:960", "-c:v", "libx264", "-preset", "slow", "-crf", "27", ...COLOUR, "-an", "-movflags", "+faststart", join(HOME, "previews", `${v.id}.mp4`)]);
  writeFileSync(join(HOME, "captions", `${v.id}.srt`), srt(p.cues));
  writeFileSync(join(HOME, "covers", `${v.id}.jpg`), await draw(page, p.frames[Math.round(v.cover * FPS)]));
  console.log(`  made ${v.id}: ${(p.frames.length / FPS).toFixed(1)} s`);
}
await browser.close();
console.log(`drew ${videos.length} videos in ${Math.round((Date.now() - began) / 1000)} s`);
if (faults.length) { console.error(faults.join("\n")); process.exit(1); }

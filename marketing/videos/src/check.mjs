/**
 * Checks the finished files, and lays out the pictures a person should look at.
 *   node marketing/videos/src/check.mjs
 * out/check/<id>.jpg: the first frame, the middle of every scene, and the last frame.
 */
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { FPS, HOME, OUT, srt, timeline } from "./timeline.mjs";
import { VIDEOS } from "./videos.mjs";

const run = promisify(execFile);
const MB = 1024 * 1024;
// Words the calendar and the message guide rule out in these videos.
const BANNED = /\b(beer|wine|cocktail|alcohol|drinks?|bars?|booze|pombe|tonightly|respia|anonymous|AI|live|verified|guaranteed|best|download now|reminders?)\b|https?:|www\.|\.com|—|!.*!/i;
mkdirSync(join(OUT, "check"), { recursive: true });

const check = async (v) => {
  const bad = [];
  const want = (ok, what) => { if (!ok) bad.push(what); };
  const file = join(OUT, `${v.id}.mp4`);
  const small = join(HOME, "previews", `${v.id}.mp4`);
  const words = join(HOME, "captions", `${v.id}.srt`);
  const cover = join(HOME, "covers", `${v.id}.jpg`);
  for (const f of [file, small, words, cover]) if (!existsSync(f)) return { v, bad: [`missing ${f}`] };
  const t = timeline(v);
  const { streams, format } = JSON.parse((await run("ffprobe", ["-v", "error", "-count_packets", "-show_streams", "-show_format", "-of", "json", file])).stdout);
  const s = streams[0];
  const sec = Number(format.duration);
  want(streams.length === 1, "has a second track (it must have no sound)");
  want(s.codec_name === "h264" && s.pix_fmt === "yuv420p", `is ${s.codec_name} ${s.pix_fmt}`);
  want(s.width === 1080 && s.height === 1920, `is ${s.width} x ${s.height}`);
  want(s.r_frame_rate === "30/1", `runs at ${s.r_frame_rate}`);
  want(Number(s.nb_read_packets) === t.frames.length, `has ${s.nb_read_packets} frames, planned ${t.frames.length}`);
  want(sec >= v.length[0] && sec <= v.length[1], `lasts ${sec.toFixed(1)} s, should be ${v.length.join(" to ")}`);
  want(statSync(small).size < 3 * MB, `preview is ${(statSync(small).size / MB).toFixed(1)} MB`);
  want(readFileSync(words, "utf8") === srt(t.cues), "captions file differs from the words on screen");
  for (const [i, c] of t.cues.entries()) {
    want(!BANNED.test(c.text), `rules out: "${c.text}"`);
    // Eighteen letters a second is a comfortable most for reading. Words stay on screen in a title.
    const until = i + 1 < t.cues.length && c.to < t.cuts[1] ? t.cuts[1] : c.to;
    want(c.text.length / ((until - c.from) / FPS) <= 18, `too quick to read: "${c.text}"`);
    want(i === 0 || c.from >= t.cues[i - 1].to, `captions overlap at "${c.text}"`);
  }
  want(t.warnings.length === 0, t.warnings.join("; "));
  const ends = [...t.cuts.slice(1), t.frames.length];
  const look = [0, ...t.cuts.flatMap((a, i) => [Math.min(a + 12, ends[i] - 1), Math.round((a + ends[i]) / 2), ends[i] - 5])];
  look.push(t.frames.length - 1);
  const pick = [...new Set(look)].sort((a, b) => a - b);
  await run("ffmpeg", ["-y", "-loglevel", "error", "-i", file, "-vf", `select='${pick.map((n) => `eq(n,${n})`).join("+")}',scale=360:-2,tile=8x${Math.ceil(pick.length / 8)}:padding=8:color=white`, "-fps_mode", "vfr", "-frames:v", "1", join(OUT, "check", `${v.id}.jpg`)]);
  return { v, bad, sec, mb: statSync(small).size / MB };
};
const results = await Promise.all(VIDEOS.map(check));
for (const r of results) console.log(r.bad.length ? `  FAIL ${r.v.id}: ${r.bad.join("; ")}` : `  ok   ${r.v.id}: ${r.sec.toFixed(1)} s, 1080 x 1920, H.264, no sound, preview ${r.mb.toFixed(2)} MB`);
const failed = results.filter((r) => r.bad.length).length;
console.log(`${results.length - failed} of ${results.length} videos pass. Look at the pictures in ${join(OUT, "check")}.`);
process.exit(failed ? 1 : 0);

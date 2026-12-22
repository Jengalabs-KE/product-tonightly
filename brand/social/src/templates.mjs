// The layouts. One function per layout, each returns the page body for one picture.
import { logo } from "./theme.mjs";

/** Sizes in pixels. `safe` is the space the channel's own buttons and names can cover. */
export const FORMATS = {
  post: { w: 1080, h: 1350, safe: { top: 72, bottom: 64, side: 72 } },
  story: { w: 1080, h: 1920, safe: { top: 270, bottom: 380, side: 72 } },
  cover: { w: 1080, h: 1920, safe: { top: 290, bottom: 680, side: 96 } },
};
const MARK = { paper: logo.light, dark: logo.dark, cobalt: logo.white };
export const GROUNDS = Object.keys(MARK);
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
/** Headlines: curly apostrophes, and "\n" starts a new line. */
const big = (s) => esc(s).replace(/'/g, "’").replace(/\n/g, "<br>");

function frame(format, ground, inner) {
  const f = FORMATS[format], s = f.safe;
  return `<div class="canvas ${ground}" style="width:${f.w}px;height:${f.h}px;padding:${s.top}px ${s.side}px ${s.bottom}px">
    <div class="wordmark" style="height:84px;margin-left:-6px">${MARK[ground]}</div>${inner}</div>`;
}
const NOTE = `<p class="note">Made-up people and places.</p>`;

/** Big words only. */
export function statement({ format, ground, headline }) {
  const size = headline.length > 40 ? 128 : 156;
  return frame(format, ground, `<div style="flex:1;display:flex;align-items:center"><h1 class="headline" style="font-size:${size}px">${big(headline)}</h1></div>`);
}
/** Words on top, one piece of the app below. */
export function panel({ format, ground, headline, panelHtml, note = NOTE }) {
  const size = headline.length <= 14 ? 150 : headline.length <= 22 ? 112 : 96;
  return frame(format, ground, `<h1 class="headline" style="font-size:${size}px;margin-top:44px">${big(headline)}</h1>
    <div style="flex:1;display:flex;align-items:center"><div class="panel" style="zoom:2.4">${panelHtml}</div></div>${note}`);
}
/** An empty ground with the logo in place, for adding words in another tool. */
export const blank = ({ format, ground }) => frame(format, ground, "");
/** The first frame of a video. The words stay inside the square a profile grid shows. */
export function cover({ ground, headline }) {
  return frame("cover", ground, `<div style="flex:1;display:flex;align-items:center"><h1 class="headline" style="font-size:${headline.length > 45 ? 108 : headline.length > 24 ? 124 : 156}px">${big(headline)}</h1></div>`);
}
/** YouTube banner: phones show only the middle 1546 x 423 of 2560 x 1440. */
export const banner = ({ tagline, line }) => `<div class="canvas cobalt" style="width:2560px;height:1440px;align-items:center;justify-content:center">
  <div data-safe="1546x423" style="width:1546px;height:423px;display:flex;align-items:center;justify-content:center;gap:90px"><div class="wordmark" style="height:210px">${logo.white}</div>
  <div><h1 class="headline" style="font-size:112px;white-space:nowrap">${big(tagline)}</h1><p style="font-size:52px;line-height:64px;margin-top:14px;white-space:nowrap">${big(line)}</p></div></div></div>`;
export const thumbnail = ({ headline }) => `<div class="canvas cobalt" style="width:1280px;height:720px;padding:64px 72px;justify-content:space-between">
  <div class="wordmark" style="height:96px;margin-left:-6px">${logo.white}</div><h1 class="headline" style="font-size:150px;padding-bottom:40px">${big(headline)}</h1></div>`;
/** Profile picture: the app icon file, full square. Channels cut their own circle. */
export const avatar = ({ size }) => `<div style="width:${size}px;height:${size}px" class="icon">${logo.icon.replace(/width="1024" height="1024" role/, `width="${size}" height="${size}" style="display:block" role`)}</div>`;

// Measures first screens on a running web server, for first-screen-budget.mjs and first-screen-check.mjs.
import http from "node:http";
import https from "node:https";
import zlib from "node:zlib";
import { assetsOf } from "./budget-lib.mjs";

/** One GET with gzip asked for; the bytes counted are the bytes on the wire, as sent. */
function get(url) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith("https") ? https : http;
    lib.get(url, { headers: { "accept-encoding": "gzip", "user-agent": "plansy-budget-check", "save-data": "off" } }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => {
        const body = Buffer.concat(chunks);
        const gz = res.headers["content-encoding"] === "gzip";
        resolve({ status: res.statusCode ?? 0, wire: body.length, gz, raw: body });
      });
    }).on("error", reject);
  });
}

/** What React writes into a 200 page when a part of it failed after the answer started: the `$RX` call
 * (not found, or a throw), or a boundary already failed with a digest. An empty digest is healthy: that
 * part is left to the browser on purpose. */
const BROKEN = /\$RX\("|<template data-dgst="(?!BAILOUT)[^"]/;

/** The parts of one route's first screen. Throws unless every answer is a 200 and the page was drawn
 * whole: a redirect or an error has no first screen, and must never read as "kept". */
export async function measureRoute(base, route) {
  const page = await get(new URL(route, base).href);
  if (page.status !== 200) throw new Error(`${route}: server answered ${page.status}, not 200`);
  const html = (page.gz ? zlib.gunzipSync(page.raw) : page.raw).toString("utf8");
  if (BROKEN.test(html)) throw new Error(`${route}: the page broke while it was drawn (answered 200)`);
  const parts = [{ url: `${route} (html)`, bytes: page.wire }];
  for (const a of assetsOf(html)) {
    const r = await get(new URL(a, base).href);
    if (r.status !== 200) throw new Error(`${a}: server answered ${r.status}, not 200`);
    parts.push({ url: a, bytes: r.wire });
  }
  return { route, parts };
}

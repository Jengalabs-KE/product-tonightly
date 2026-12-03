// Screenshots of the guest page v2 against the local mock, at 390 (phone) and 1440 (desktop), light and dark.
//   node shoot-v2.mjs --web http://127.0.0.1:5186 --out shots
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const web = arg("web", "http://127.0.0.1:5186");
const out = arg("out", "shots");
mkdirSync(out, { recursive: true });

const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
async function shot(page, name) { await page.waitForTimeout(150); await page.screenshot({ path: `${out}/v2-${name}.png`, fullPage: false }); }

for (const scheme of ["light", "dark"]) {
  for (const [label, vp] of [["390", { width: 390, height: 844 }], ["1440", { width: 1440, height: 1000 }]]) {
    const ctx = await browser.newContext({ viewport: vp, colorScheme: scheme, deviceScaleFactor: label === "390" ? 2 : 1, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.goto(`${web}/p/FRIDINNER`);
    await page.getByRole("heading", { name: "Which works for you?" }).waitFor();
    await shot(page, `simple-choose-${label}-${scheme}`);
    await page.getByRole("button", { name: /I.m in, Saffron Yard/ }).click();
    await page.getByTestId("you-are-in").waitFor();
    await shot(page, `simple-in-${label}-${scheme}`);
    await page.getByRole("button", { name: "Done" }).click();
    await page.getByTestId("who-in").waitFor();
    await shot(page, `simple-plan-${label}-${scheme}`);
    await page.goto(`${web}/p/OPENVOTE1`);
    await page.getByRole("heading", { name: "Which places work?" }).waitFor();
    await page.getByRole("button", { name: "In on Saffron Yard" }).click();
    await page.getByRole("button", { name: "Maybe on Lantern House" }).click();
    await page.getByRole("button", { name: "Pass on Kiko's Kitchen" }).click();
    await page.waitForTimeout(400);
    await shot(page, `open-voted-${label}-${scheme}`);
    await page.goto(`${web}/p/LOCKEDPLAN`);
    await page.getByTestId("its-on").waitFor();
    await shot(page, `its-on-${label}-${scheme}`);
    // a wrong token
    await ctx.addCookies([{ name: "pgt_FRIDINNER", value: "not-a-real-token-0000000000", url: web }]);
    await page.goto(`${web}/p/FRIDINNER`);
    await page.getByTestId("msg-bad_token").waitFor();
    await shot(page, `wrong-token-${label}-${scheme}`);
    await page.goto(`${web}/p/NOSUCHLINK`);
    await page.getByTestId("msg-gone").waitFor();
    await shot(page, `expired-${label}-${scheme}`);
    await ctx.close();
  }
}
await browser.close();

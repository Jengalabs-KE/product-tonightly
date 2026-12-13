/**
 * Square up never moves money (founder decision 3): the app only shows amounts and a number to pay from
 * the person's own M-Pesa, and the "I paid" tick is a word. These tests read the source of this folder
 * and fail if anything here could start a payment, ask for a card or a PIN, or call a route that does.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { routes } from "@tonightly/contracts";
import { describe, expect, it } from "vitest";

const root = join(__dirname, "..");
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === "__tests__" || name === "e2e" ? [] : sources(p);
    return /\.(ts|tsx)$/.test(name) ? [p] : [];
  });
}
const files = sources(root);
const text = (p: string) => readFileSync(p, "utf8");

describe("nothing in the night folder starts a payment", () => {
  it("has source files to read", () => {
    expect(files.length).toBeGreaterThan(15);
  });

  it("calls only these routes (none of them takes money)", () => {
    const used = new Set<string>();
    for (const f of files) for (const m of text(f).matchAll(/\.call\(\s*"([A-Za-z]+)"/g)) used.add(m[1]!);
    expect([...used].sort()).toEqual(
      ["createSquareUp", "discardSquareUp", "getEvent", "getNight", "getPlace", "getSquareUp", "nightAskHomeSafe", "nightHere", "nightHomeSafe", "postMessage", "squareUpPosted", "squareUpShare",
        // Square up: the guests who joined by the plan link (a read).
        "listPlanGuests",
        // pt41: the shared album on a happened plan.
        "getAlbum", "startAlbumPhoto", "finishAlbumPhoto", "removeAlbumPhoto", "reportAlbumPhoto"].sort(),
    );
    for (const name of used) expect(Object.keys(routes)).toContain(name);
    // No route in the contract takes a payment, a card or a till: check the whole table, so a new one can't slip in unseen.
    const paying = Object.entries(routes).filter(([n, r]) => /stk|payment|charge|checkout|creditcard|bankcard|mpesa-express|deposit|refund|\/cards?(\/|$)/i.test(`${n} ${r.path}`));
    expect(paying.map(([n]) => n)).toEqual([]);
  });

  it("has no M-Pesa prompt, card form, PIN field or payment call", () => {
    const bad = /stk|daraja|processrequest|stkpush|payment[_ -]?intent|createpayment|startpayment|\bcvv\b|card[_ -]?number|keyboardType="number-pad"[^>]*pin|secureTextEntry|\btill\b/i;
    for (const f of files) {
      const src = text(f).replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
      // Words in plain sentences that say we never do these are fine: only code and screen text that offer them count.
      const hit = src.match(bad);
      expect(hit ? `${f}: ${hit[0]}` : null).toBeNull();
    }
  });

  it("opens only links to other apps, and the Square up screens open none that carry money", () => {
    const src = text(join(root, "screens", "SquareUp.tsx"));
    const opened = [...src.matchAll(/device\.open\(([^)]*)\)/g)].map((m) => m[1]!);
    // The only thing it opens is a WhatsApp share of the split or a reminder, made on the person's own phone.
    for (const o of opened) expect(o).toMatch(/whatsappShareUrl/);
  });
});

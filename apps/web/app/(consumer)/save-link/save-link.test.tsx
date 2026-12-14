// Save from a link on the web: what the page takes from its address, and the installed app's share target.
import { readShare } from "@tonightly/contracts";
import { describe, expect, it } from "vitest";
import manifest from "../../manifest";
import { sharedFrom } from "./model";

describe("save from a link (web)", () => {
  it("joins the words and the link the way a share sends them", () => {
    const text = sharedFrom({ title: "Garden bar", text: "Karen", url: "https://vm.tiktok.com/ZMabc/" });
    expect(text).toBe("Garden bar Karen https://vm.tiktok.com/ZMabc/");
    expect(readShare(text)).toMatchObject({ ok: true, link: "https://vm.tiktok.com/ZMabc/", words: "Garden bar Karen" });
  });
  it("finds a link some apps put in the text", () => {
    expect(readShare(sharedFrom({ text: "Look https://www.instagram.com/reel/abc/?igsh=1" }))).toMatchObject({ ok: true, link: "https://www.instagram.com/reel/abc/" });
  });
  it("turns another site away and takes the first value of a repeated one", () => {
    expect(readShare(sharedFrom({ url: "https://example.org/x" })).ok).toBe(false);
    expect(sharedFrom({ url: ["https://instagram.com/p/a", "https://example.org"] })).toBe("https://instagram.com/p/a");
  });
  it("the web app takes shares into Save from a link with a plain GET", () => {
    expect(manifest().share_target).toMatchObject({ action: "/save-link", method: "GET", params: { url: "url", text: "text", title: "title" } });
  });
});

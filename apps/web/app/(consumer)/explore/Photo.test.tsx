// @vitest-environment jsdom
// M9-10: a photo still on its way fades in as it lands; one already here is simply shown. Made-up data only.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Photo } from "./Photo";

afterEach(() => vi.restoreAllMocks());
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const photo = <Photo src="/made-up.jpg" alt="A made-up terrace" width={1200} height={900} />;
async function shown(complete: boolean) {
  vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(complete);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  await act(async () => root.render(photo));
  return { img: host.querySelector("img")!, root };
}

describe("M9-10: photos have a size and fade in", () => {
  it("the page as sent has the size and hides nothing, so the photo shows with no script", () => {
    const html = renderToStaticMarkup(photo);
    expect(html).toContain('width="1200" height="900"');
    expect(html).toContain('class="c-photo"');
    expect(html).not.toContain("data-waiting");
  });
  it("waits for a photo on its way, then shows it, also when it cannot load", async () => {
    for (const end of ["load", "error"]) {
      const { img, root } = await shown(false);
      expect(img.hasAttribute("data-waiting")).toBe(true);
      img.dispatchEvent(new Event(end));
      expect(img.hasAttribute("data-waiting"), end).toBe(false);
      await act(async () => root.unmount());
    }
  });
  it("leaves a photo that is already here alone", async () => {
    const { img, root } = await shown(true);
    expect(img.hasAttribute("data-waiting")).toBe(false);
    await act(async () => root.unmount());
  });
});

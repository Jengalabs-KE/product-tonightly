// The "Open source" link on an Ask card is measured in the browser: its words sit beside or below the source
// line, never over it, and its tap area is 44 px high. The Ask call is answered here with a made-up answer.
import { expect, test } from "@playwright/test";
import { GRILL, answerOf, streamLines } from "../../../../test/ask-fixture";
import { API, saidYesToTilly } from "../support";

const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };

test("the source link of an Ask card is not drawn over the source line", async ({ page }) => {
  await saidYesToTilly(page);
  await page.route(`${API}/ask`, (route) =>
    route.request().method() === "OPTIONS"
      ? route.fulfill({ status: 204, headers: CORS })
      : route.fulfill({ status: 200, headers: { ...CORS, "content-type": "application/x-ndjson" }, body: streamLines(answerOf([GRILL])).join("\n") + "\n" }),
  );
  for (const width of [320, 393, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/ask?q=grill%20tonight");
    const link = page.getByTestId("card-sources").first().getByRole("link", { name: /^Open source/ });
    await expect(link).toBeVisible();
    // The drawn words of the link are measured, not its box: the tap box reaches past them on purpose.
    const { words, drawn, tapHeight } = await link.evaluate((a) => {
      const range = document.createRange();
      range.selectNodeContents(a.firstChild!);
      return {
        words: a.previousElementSibling!.getBoundingClientRect().toJSON() as DOMRect,
        drawn: range.getBoundingClientRect().toJSON() as DOMRect,
        tapHeight: a.getBoundingClientRect().height,
      };
    });
    // Beside the words the two may share rows; below them the link's words start where the source line ends.
    const overlap = drawn.left >= words.right ? 0 : Math.max(0, Math.round(words.bottom - drawn.top));
    // The font's own box may reach 2 px into the spacing of the line above (no letter does). Without the tap
    // height the words are 10 px up, over the letters.
    expect({ width, clear: overlap <= 2, tapHeight }).toEqual({ width, clear: true, tapHeight: 44 });
  }
});

// The line on an Ask card that says where it is from is measured in the browser: the link is that whole line, its words
// stand under the ones above it and over the buttons, never across them, and its tap area is 44 px high. The Ask call is answered here with a made-up answer.
import { expect, test } from "@playwright/test";
import { GRILL, answerOf, streamLines } from "../../../../test/ask-fixture";
import { API, saidYesToTilly } from "../support";

const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };

test("the source link of an Ask card is its whole source line, clear of the lines around it", async ({ page }) => {
  await saidYesToTilly(page);
  await page.route(`${API}/ask`, (route) =>
    route.request().method() === "OPTIONS"
      ? route.fulfill({ status: 204, headers: CORS })
      : route.fulfill({ status: 200, headers: { ...CORS, "content-type": "application/x-ndjson" }, body: streamLines(answerOf([GRILL])).join("\n") + "\n" }),
  );
  for (const width of [320, 393, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/ask?q=grill%20tonight");
    const link = page.getByTestId("card-sources").first().getByRole("link", { name: /^Checked .+ · / });
    await expect(link).toBeVisible();
    const { above, words, below, tapHeight } = await link.evaluate((a) => {
      const range = document.createRange();
      range.selectNodeContents(a.firstChild!);
      const drawn = range.getBoundingClientRect();
      const line = a.parentElement!;
      return { above: line.previousElementSibling!.getBoundingClientRect().bottom, words: [drawn.top, drawn.bottom], below: line.nextElementSibling!.getBoundingClientRect().top, tapHeight: a.getBoundingClientRect().height };
    });
    expect({ width, clear: words[0]! >= above && words[1]! <= below, tall: tapHeight >= 44 }).toEqual({ width, clear: true, tall: true });
  }
});

// The web shows these words only when no plan has loaded, so they must not speak of a vote.
// (The phone keeps votes while offline and has its own words.)
import { expect, it } from "vitest";
import { ERROR_COPY } from "../src/lib/copy";

it("says only that there is no internet and to try again", () => {
  expect(ERROR_COPY.network.body).toBe("We can't reach the internet. Try again.");
});

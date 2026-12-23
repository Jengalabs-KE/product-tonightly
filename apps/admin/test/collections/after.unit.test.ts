import { describe, expect, it } from "vitest";
import { pageAfter } from "../../src/collections/after.ts";

describe("where a collection button goes when it is done", () => {
  it("goes to the offline notice when the action took the collection down", () => {
    expect(pageAfter({ unpublished: true }, { offlineTo: "/collections/a?offline=1" })).toBe("/collections/a?offline=1");
  });
  it("otherwise goes where the button says, or nowhere", () => {
    expect(pageAfter({ unpublished: false }, { offlineTo: "/x", goTo: "/y" })).toBe("/y");
    expect(pageAfter(null, { offlineTo: "/x" })).toBeNull();
  });
});

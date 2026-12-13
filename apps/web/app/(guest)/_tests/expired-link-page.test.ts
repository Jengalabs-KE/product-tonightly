/** The expired-link pages follow the spec wording and point to the home page. */
import { describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));

import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LinkGone } from "../_components/LinkGone";
import { Message } from "../_components/guest/Message";

const expectSpec = (html: string) => {
  expect(html).toContain("This link has expired.");
  expect(html).toContain("Ask whoever sent it for a new one.");
  expect(html).toMatch(/<a [^>]*href="\/"[^>]*>See what(&#x27;|&apos;|')s on in Nairobi<\/a>/);
};

describe("expired link page", () => {
  it.each(["plan", "party"] as const)("LinkGone (%s) uses the spec wording", (what) => {
    expectSpec(renderToStaticMarkup(React.createElement(LinkGone, { reason: "expired", what })));
  });
  it("Message gone uses the spec wording", () => {
    expectSpec(renderToStaticMarkup(React.createElement(Message, { kind: "gone", code: "ABC" })));
  });
});

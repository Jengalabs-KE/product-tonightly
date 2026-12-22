// A signed-in page starts as its own shape, one screen high, so the footer never jumps (M4-06).
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/plans" }));
vi.mock("../session/SessionProvider", () => ({ useSession: () => ({ state: { status: "loading", me: null } }) }));
const { RequireSignIn } = await import("../session/RequireSignIn");

it("shows a page skeleton, not a spinner, while the session loads", () => {
  const html = renderToStaticMarkup(<RequireSignIn>secret</RequireSignIn>);
  expect(html).toContain('role="progressbar"');
  expect(html).toContain("tn-skel");
  expect(html).not.toMatch(/tn-spinner|secret/);
});
it("the page is at least one screen high", () => {
  expect(readFileSync(new URL("../consumer.css", import.meta.url), "utf8")).toMatch(/\.c-main \{[^}]*min-height: 100dvh/);
});
it("a long page can skip laying out what is far below (M5-09)", () => {
  expect(readFileSync(new URL("../consumer.css", import.meta.url), "utf8")).toMatch(/\.c-below \{ content-visibility: auto; contain-intrinsic-size: auto var\(--c-below, 40rem\);/);
});

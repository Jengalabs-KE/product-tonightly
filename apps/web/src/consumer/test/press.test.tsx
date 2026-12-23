// The shell answers a tap at once (design/MOTION.md): links press, and a link whose page is still loading stays dimmed.
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const status = vi.hoisted(() => ({ pending: false }));
vi.mock("next/link", () => ({
  default: ({ href, children, prefetch: _p, ...rest }: { href: string; children?: React.ReactNode; prefetch?: boolean }) => <a href={href} {...rest}>{children}</a>,
  useLinkStatus: () => status,
}));
vi.mock("next/navigation", () => ({ usePathname: () => "/explore" }));

const { ButtonLink, ChipLink } = await import("../components/links");
const { BottomTabs } = await import("../components/Nav");
const { Section } = await import("../components/Section");
const css = readFileSync(new URL("../consumer.css", import.meta.url), "utf8");
const marks = (el: React.ReactElement) => renderToStaticMarkup(el).match(/class="c-wait"/g)?.length ?? 0;

beforeEach(() => {
  status.pending = false;
});

describe("a tapped link", () => {
  it("shows nothing extra until its page is on the way", () => {
    expect(marks(<ButtonLink href="/plans">Plans</ButtonLink>)).toBe(0);
  });
  it("is marked while it waits: buttons, chips, tabs and See all", () => {
    status.pending = true;
    expect(marks(<ButtonLink href="/plans">Plans</ButtonLink>)).toBe(1);
    expect(marks(<ChipLink href="/events">Tonight</ChipLink>)).toBe(1);
    expect(marks(<Section title="Tonight" more={{ href: "/events", label: "See all" }}>x</Section>)).toBe(1);
    expect(marks(<BottomTabs />)).toBe(renderToStaticMarkup(<BottomTabs />).match(/<a /g)!.length);
  });
  it("a link that leaves the site is not watched", () => {
    status.pending = true;
    expect(marks(<ButtonLink href="https://example.com" external>Map</ButtonLink>)).toBe(0);
  });
  it("the mark is hidden and dims its link", () => {
    status.pending = true;
    expect(renderToStaticMarkup(<ChipLink href="/events">Tonight</ChipLink>)).toContain('<span class="c-wait" hidden=""></span>');
    expect(css).toContain("a:has(> .c-wait) { opacity: 0.6; }");
  });
});

describe("the shell's press", () => {
  it("covers the header, footer, logo and text buttons, and only dims under Reduce Motion", () => {
    const [press, reduced] = [...css.matchAll(/:is\(([^)]*)\):active \{([^}]*)\}/g)];
    expect(press![1]).toMatch(/\.c-top-links a, \.c-foot a,.*\.c-logo, \.c-avatar-link, \.c-link-btn/);
    expect(press![2]).toContain("transform: scale(0.97); opacity: 0.85");
    expect(reduced![1]).toBe(press![1]);
    expect(reduced![2]!.trim()).toBe("transform: none;");
  });
});

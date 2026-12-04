import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { BuzzLine, BuzzPill, BuzzSheet } from "./Buzz";
import { BuzzSheet as V2BuzzSheet } from "../v2/buzz";
import { BUZZ_STATES } from "./states";
import { buzzStories } from "./stories";

const state = (id: string) => BUZZ_STATES.find((s) => s.id === id)!;

describe("BuzzPill on a card", () => {
  it("no buzz: draws nothing at all", () => {
    for (const id of ["none", "held"]) {
      const { container } = render(<><BuzzPill text={state(id).text} /><BuzzLine text={state(id).text} onOpen={() => {}} /><BuzzSheet sheet={state(id).sheet} open inline onClose={() => {}} /></>);
      expect(container.innerHTML).toBe("");
    }
  });

  it("hot: a neutral pill with the short count, read out in full", () => {
    const { container } = render(<BuzzPill text={state("hot").text} />);
    const pill = container.firstElementChild!;
    expect(pill.className).toContain("tn-b-promo");
    expect(pill.className).not.toMatch(/tn-b-(new|live|glow)/);
    expect(pill.getAttribute("data-buzz")).toBe("flame");
    expect(pill.querySelector("[data-part=pill]")!.textContent).toBe("120+ this week");
    expect(pill.querySelector(".tn-sr")!.textContent).toBe("120 plus mentions this week on news and guides and Plansy.");
  });

  it("rising: the pill stays short; the line says up from last week", () => {
    const onOpen = vi.fn();
    render(<><BuzzPill text={state("rising").text} /><BuzzLine text={state("rising").text} onOpen={onOpen} /></>);
    const line = screen.getByRole("button");
    expect(line.textContent).toBe("40+ mentions this week · news and guides, Plansy · up from last week");
    expect(line.getAttribute("aria-haspopup")).toBe("dialog");
    fireEvent.click(line);
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it("every pill fits a card (32 characters at most)", () => {
    for (const s of BUZZ_STATES) if (s.text) expect(s.text.pill.length).toBeLessThanOrEqual(32);
  });
});

describe("BuzzSheet: where this buzz comes from", () => {
  it("hot: families, credit links that open safely, and the footer", () => {
    render(<BuzzSheet sheet={state("hot").sheet} open inline onClose={() => {}} />);
    expect(screen.getByRole("dialog", { name: "Where this buzz comes from" })).toBeTruthy();
    expect(screen.getByText("News and guides: 3 pieces from 2 outlets")).toBeTruthy();
    const link = screen.getByRole("link", { name: /Open source/ });
    expect(link.getAttribute("href")).toBe("https://cityguide.example/best");
    expect(link.getAttribute("rel")).toContain("noopener");
    expect(screen.getByText(/Venues cannot pay for this\./)).toBeTruthy();
  });

  it("rising: the sheet leads with the rising line", () => {
    render(<BuzzSheet sheet={state("rising").sheet} open inline onClose={() => {}} />);
    expect(screen.getByText(/up from last week/)).toBeTruthy();
  });

  it("Selling fast: names the seller and when, with the ticket button", () => {
    render(<BuzzSheet sheet={state("selling-fast").sheet} open inline onClose={() => {}} ticketHref={state("selling-fast").ticketHref} />);
    expect(screen.getByText("Tickets (test) shows few tickets left · checked 40 minutes ago")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Get tickets/ }).getAttribute("href")).toBe("https://tickets.example.test/e/1");
  });

  it("closes with Done", () => {
    const onClose = vi.fn();
    render(<BuzzSheet sheet={state("hot").sheet} open inline onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe("v2 BuzzSheet (kit): links", () => {
  const withLink = (url: string) => ({ ...state("hot").sheet!, links: [{ family: "press", source: "City guide (test)", url, when: "3 hours ago" }] });
  const opens = (url: string) => {
    const { container, unmount } = render(<V2BuzzSheet sheet={withLink(url)} open inline onClose={() => {}} />);
    const found = container.querySelectorAll("a.bz-link").length;
    unmount();
    return found === 1;
  };

  it("a control character from U+0080 to U+009F inside the address is no link", () => {
    expect(opens("https://\u0085x.example")).toBe(false);
    expect(opens("https://x.exa\u009Fmple/a")).toBe(false);
    expect(opens("https://\u007Fx.example")).toBe(false);
  });

  it("only an http or https address with a host is a link", () => {
    expect(opens("https://cityguide.example/best")).toBe(true);
    expect(opens("http://cityguide.example")).toBe(true);
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "file:///etc/passwd", "//cityguide.example", "/best", "https://", "https:cityguide.example", "ftp://cityguide.example"]) {
      expect(opens(bad), bad).toBe(false);
    }
  });

});

describe("stories", () => {
  it("one story per state renders, and every control has a name", () => {
    expect(buzzStories.map((s) => s.id)).toEqual(["buzz-none", "buzz-held", "buzz-hot", "buzz-rising", "buzz-selling-fast", "buzz-saved"]);
    for (const s of buzzStories) {
      const { container, unmount } = render(<>{s.render()}</>);
      for (const el of container.querySelectorAll("button, a[href], [role=dialog]")) {
        const name = el.getAttribute("aria-label") ?? el.textContent ?? "";
        expect(name.trim(), `${s.id}: ${el.outerHTML.slice(0, 80)}`).not.toBe("");
      }
      unmount();
    }
  });
});

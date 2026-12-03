import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { BuzzLine, BuzzPill, BuzzSheet } from "./Buzz";
import { BUZZ_STATES } from "./states";
import { buzzStories } from "./stories";

// Rendered through react-native-web in jsdom, as the package's own tests.
const state = (id: string) => BUZZ_STATES.find((s) => s.id === id)!;

describe("BuzzPill on a card", () => {
  it("no buzz: draws nothing at all", () => {
    for (const id of ["none", "held"]) {
      const { container } = render(<><BuzzPill text={state(id).text} /><BuzzLine text={state(id).text} onOpen={() => {}} /><BuzzSheet sheet={state(id).sheet} open inline onClose={() => {}} /></>);
      expect(container.textContent).toBe("");
    }
  });

  it("hot: the short count on the card, the full sentence for screen readers", () => {
    render(<BuzzPill text={state("hot").text} testID="pill" />);
    const pill = screen.getByTestId("pill");
    expect(pill.textContent).toBe("120+ this week");
    expect(pill.getAttribute("aria-label")).toBe("120 plus mentions this week on news and guides and Plansy.");
  });

  it("rising: the line says up from last week and opens the sheet", () => {
    const onOpen = vi.fn();
    render(<BuzzLine text={state("rising").text} onOpen={onOpen} />);
    const line = screen.getByRole("button", { name: /up from last week\. Where this buzz comes from/ });
    expect(line.textContent).toBe("40+ mentions this week · news and guides, Plansy · up from last week");
    fireEvent.click(line);
    expect(onOpen).toHaveBeenCalledOnce();
  });
});

describe("BuzzSheet: where this buzz comes from", () => {
  it("hot: families, a credit link, and the footer", () => {
    render(<BuzzSheet sheet={state("hot").sheet} open inline onClose={() => {}} />);
    expect(screen.getByRole("dialog", { name: "Where this buzz comes from" })).toBeTruthy();
    expect(screen.getByText("• Posters: forwarded by 6 people")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Open source: City guide (test)" })).toBeTruthy();
    expect(screen.getByText(/Venues cannot pay for this\./)).toBeTruthy();
  });

  it("rising: the sheet leads with the rising line", () => {
    render(<BuzzSheet sheet={state("rising").sheet} open inline onClose={() => {}} />);
    expect(screen.getByText(/up from last week/)).toBeTruthy();
  });

  it("Selling fast: names the seller and when, with the ticket button", () => {
    render(<BuzzSheet sheet={state("selling-fast").sheet} open inline onClose={() => {}} ticketHref={state("selling-fast").ticketHref} />);
    expect(screen.getByText("Tickets (test) shows few tickets left · checked 40 minutes ago")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Get tickets/ })).toBeTruthy();
  });

  it("closes with Done", () => {
    const onClose = vi.fn();
    render(<BuzzSheet sheet={state("hot").sheet} open inline onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe("stories", () => {
  it("one story per state renders", () => {
    expect(buzzStories.map((s) => s.id)).toEqual(["buzz-none", "buzz-held", "buzz-hot", "buzz-rising", "buzz-selling-fast", "buzz-saved"]);
    for (const s of buzzStories) {
      const { container, unmount } = render(<>{s.render()}</>);
      expect(container.textContent === "").toBe(s.id === "buzz-none" || s.id === "buzz-held");
      unmount();
    }
  });
});

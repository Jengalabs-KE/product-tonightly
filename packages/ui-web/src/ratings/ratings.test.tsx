import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { CardRating, RatingsBySource } from "./Ratings";
import { RATINGS_STATES } from "./states";
import { ratingsStories } from "./stories";

const state = (id: string) => RATINGS_STATES.find((s) => s.id === id)!;

describe("RatingsBySource: each rating shows its source label", () => {
  it("ready: Friends, Plansy Takes and Google rows, each with its label, count and words for screen readers", () => {
    const { container } = render(<RatingsBySource state="ready" view={state("all").view} />);
    expect(screen.getByRole("heading", { name: "Ratings by source" })).toBeTruthy();
    const rows = [...container.querySelectorAll("li[data-rating]")];
    expect(rows.map((r) => r.getAttribute("data-rating"))).toEqual(["friends", "plansy", "outside"]);
    expect(rows.map((r) => r.querySelector("[data-part=source]")!.textContent)).toEqual(["Friends", "Plansy Takes", "Google"]);
    expect(rows.map((r) => r.querySelector("[data-part=value]")!.textContent)).toEqual(["4.5 ★", "4.2 ★", "4.4 ★"]);
    expect(rows[2]!.querySelector("[data-part=count]")!.textContent).toBe("1,210 ratings · via third-party data, checked 12 Nov");
    expect(rows[1]!.querySelector(".tn-sr")!.textContent).toBe("Plansy Takes: 4.2 out of 5 from 38 Takes, 62% backed by a visit.");
  });

  it("every row in every state has a visible, non-empty source label", () => {
    for (const s of RATINGS_STATES) {
      if (!s.view) continue;
      const { container, unmount } = render(<RatingsBySource state="ready" view={s.view} />);
      for (const r of container.querySelectorAll("li[data-rating]")) expect(r.querySelector("[data-part=source]")!.textContent!.trim()).not.toBe("");
      unmount();
    }
  });

  it("the card line names its source", () => {
    const { container } = render(<CardRating line={state("new-with-google").card} />);
    const el = container.firstElementChild!;
    expect(el.getAttribute("data-rating-source")).toBe("Google");
    expect(el.querySelector("[data-part=line]")!.textContent).toBe("★ 4.4 Google (1.2k)");
    expect(el.querySelector(".tn-sr")!.textContent).toBe("4.4 out of 5 on Google from 1,210 ratings.");
    expect(render(<CardRating line={null} />).container.innerHTML).toBe("");
  });
});

describe("RatingsBySource: never averaged together", () => {
  it("draws only the numbers it is given, one per source, and no combined number", () => {
    const { container } = render(<RatingsBySource state="ready" view={state("all").view} />);
    const values = [...container.querySelectorAll("[data-part=value]")].map((v) => v.textContent);
    expect(values).toEqual(["4.5 ★", "4.2 ★", "4.4 ★"]);
    // The mean of 4.5, 4.2 and 4.4 (4.4 rounded) is also Google's own number; check the two-source means instead.
    expect(container.textContent).not.toMatch(/4\.35|4\.3 ★|4\.45|4\.37/);
    expect(container.querySelector("[data-part=note]")!.textContent).toMatch(/never mix them into one number/);
  });

  it("a row with no number shows a dash, not a number borrowed from another source", () => {
    const { container } = render(<RatingsBySource state="ready" view={state("new-with-google").view} />);
    const plansy = container.querySelector("li[data-rating=plansy]")!;
    expect(plansy.querySelector("[data-part=value]")!.textContent).toBe("—");
    expect(plansy.querySelector("[data-part=count]")!.textContent).toBe("3 Takes · New on Plansy");
  });
});

describe("RatingsBySource: link-outs", () => {
  it("the outside row links to its own page in a new tab, tracked", () => {
    const onLinkOut = vi.fn();
    render(<RatingsBySource state="ready" view={state("all").view} onLinkOut={onLinkOut} />);
    const link = screen.getByRole("link", { name: "See on Google (opens a new tab)" });
    expect(link.getAttribute("href")).toBe("https://www.google.com/maps/place/?q=place_id:fxv-00001");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toContain("noopener");
    fireEvent.click(link);
    expect(onLinkOut).toHaveBeenCalledWith(expect.objectContaining({ source: "Google" }));
  });

  it("vendor off: See on Google Maps and See on TripAdvisor", () => {
    render(<RatingsBySource state="ready" view={state("vendor-off").view} />);
    expect(screen.getByRole("link", { name: /See on Google Maps/ }).getAttribute("href")).toMatch(/^https:\/\/www\.google\.com\/maps\/search\//);
    expect(screen.getByRole("link", { name: /See on TripAdvisor/ }).getAttribute("href")).toMatch(/^https:\/\/www\.tripadvisor\.com\/Search\?q=/);
  });

  it("our own rows open the Takes tab", () => {
    const onOpenTakes = vi.fn();
    render(<RatingsBySource state="ready" view={state("all").view} onOpenTakes={onOpenTakes} />);
    fireEvent.click(screen.getByRole("button", { name: /^Plansy Takes: 4\.2 .* Open Takes$/ }));
    expect(onOpenTakes).toHaveBeenCalledOnce();
  });
});

describe("RatingsBySource: loading, empty and error states", () => {
  it("loading: busy, a status for screen readers, no numbers", () => {
    const { container } = render(<RatingsBySource state="loading" view={null} />);
    expect(container.querySelector("section")!.getAttribute("aria-busy")).toBe("true");
    expect(screen.getByRole("status").textContent).toBe("Loading ratings");
    expect(container.querySelector("[data-part=value]")).toBeNull();
  });

  it("error: says so and offers Try again", () => {
    const onRetry = vi.fn();
    render(<RatingsBySource state="error" view={null} onRetry={onRetry} />);
    expect(screen.getByRole("alert").textContent).toContain("We couldn't load the ratings.");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("empty: invites a first Take and still offers the two links", () => {
    const { container } = render(<RatingsBySource state="empty" view={state("empty").view} />);
    expect(container.querySelector("[data-part=empty]")!.textContent).toBe("No ratings yet. Be the first to post a Take.");
    expect(container.querySelectorAll("[data-part=links] a")).toHaveLength(2);
  });

  it("every story renders on the server without throwing", () => {
    expect(ratingsStories).toHaveLength(RATINGS_STATES.length);
    for (const s of ratingsStories) expect(renderToStaticMarkup(<>{s.render()}</>)).toContain("Ratings by source");
  });
});

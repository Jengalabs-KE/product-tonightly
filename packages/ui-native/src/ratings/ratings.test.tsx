import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { Linking } from "react-native";
import { CardRating, RatingsBySource } from "./Ratings";
import { RATINGS_STATES } from "./states";
import { ratingsStories } from "./stories";

// Rendered through react-native-web in jsdom, as the package's own tests.
const state = (id: string) => RATINGS_STATES.find((s) => s.id === id)!;
const text = (id: string) => screen.getByTestId(id).textContent;

describe("RatingsBySource: each rating shows its source label", () => {
  it("ready: Friends, Plansy Takes and Google tiles, each labelled, with counts and spoken words", () => {
    render(<RatingsBySource state="ready" view={state("all").view} />);
    expect(screen.getByRole("heading", { name: "Ratings by source" })).toBeTruthy();
    expect(["friends", "plansy", "outside"].map((k) => text(`source-${k}`))).toEqual(["Friends", "Plansy Takes", "Google"]);
    expect(["friends", "plansy", "outside"].map((k) => text(`value-${k}`))).toEqual(["4.5 ★", "4.2 ★", "4.4 ★"]);
    expect(text("count-outside")).toBe("1,210 ratings · via third-party data, checked 12 Nov");
    expect(screen.getByLabelText("Google: 4.4 out of 5 from 1,210 ratings, via third-party data, checked 12 Nov.")).toBeTruthy();
  });

  it("every tile in every state has a non-empty source label", () => {
    for (const s of RATINGS_STATES) {
      if (!s.view) continue;
      const { unmount } = render(<RatingsBySource state="ready" view={s.view} />);
      for (const r of s.view.rows) expect(text(`source-${r.kind}`)!.trim()).toBe(r.source);
      unmount();
    }
  });

  it("the card line names its source", () => {
    render(<CardRating line={state("all").card} testID="card" />);
    expect(text("card")).toBe("★ 4.2 Plansy (38)");
    expect(screen.getByTestId("card").getAttribute("aria-label")).toBe("4.2 out of 5 on Plansy from 38 Takes.");
    expect(render(<CardRating line={null} />).container.textContent).toBe("");
  });
});

describe("RatingsBySource: never averaged together", () => {
  it("draws only each source's own number, and no combined one", () => {
    const { container } = render(<RatingsBySource state="ready" view={state("all").view} />);
    expect(container.textContent).not.toMatch(/4\.35|4\.3 ★|4\.45|4\.37/);
    expect(text("ratings-note")).toMatch(/never mix them into one number/);
  });

  it("a tile with no number shows a dash, not a number from another source", () => {
    render(<RatingsBySource state="ready" view={state("new-with-google").view} />);
    expect(text("value-plansy")).toBe("—");
    expect(text("value-outside")).toBe("4.4 ★");
  });
});

describe("RatingsBySource: link-outs", () => {
  it("the outside tile opens its own page, tracked", () => {
    const openURL = vi.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const onLinkOut = vi.fn();
    render(<RatingsBySource state="ready" view={state("all").view} onLinkOut={onLinkOut} />);
    fireEvent.click(screen.getByRole("link", { name: "See on Google" }));
    expect(onLinkOut).toHaveBeenCalledWith(expect.objectContaining({ source: "Google" }));
    expect(openURL).toHaveBeenCalledWith("https://www.google.com/maps/place/?q=place_id:fxv-00001");
    openURL.mockRestore();
  });

  it("vendor off: See on Google Maps and See on TripAdvisor", () => {
    const openURL = vi.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    render(<RatingsBySource state="ready" view={state("vendor-off").view} />);
    fireEvent.click(screen.getByRole("link", { name: "See on TripAdvisor" }));
    expect(openURL.mock.calls[0]![0]).toMatch(/^https:\/\/www\.tripadvisor\.com\/Search\?q=/);
    expect(screen.getByRole("link", { name: "See on Google Maps" })).toBeTruthy();
    openURL.mockRestore();
  });

  it("our own tiles open the Takes tab", () => {
    const onOpenTakes = vi.fn();
    render(<RatingsBySource state="ready" view={state("all").view} onOpenTakes={onOpenTakes} />);
    fireEvent.click(screen.getByRole("button", { name: /^Friends: 4\.5 .* Open Takes$/ }));
    expect(onOpenTakes).toHaveBeenCalledOnce();
  });
});

describe("RatingsBySource: loading, empty and error states", () => {
  it("loading: busy, no numbers", () => {
    const { container } = render(<RatingsBySource state="loading" view={null} />);
    expect(screen.getByTestId("ratings-loading")).toBeTruthy();
    expect(screen.getByLabelText("Loading ratings")).toBeTruthy();
    expect(container.textContent).not.toMatch(/★/);
  });

  it("error: says so and offers Try again", () => {
    const onRetry = vi.fn();
    render(<RatingsBySource state="error" view={null} onRetry={onRetry} />);
    expect(text("ratings-error")).toContain("We couldn't load the ratings.");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("empty: invites a first Take and still offers the two links", () => {
    render(<RatingsBySource state="empty" view={state("empty").view} />);
    expect(text("ratings-empty")).toBe("No ratings yet. Be the first to post a Take.");
    expect(screen.getAllByRole("link")).toHaveLength(2);
  });

  it("every story renders", () => {
    expect(ratingsStories).toHaveLength(RATINGS_STATES.length);
    for (const s of ratingsStories) {
      const { container, unmount } = render(<>{s.render()}</>);
      expect(container.textContent).toContain("Ratings by source");
      unmount();
    }
  });
});

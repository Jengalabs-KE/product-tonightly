import { ThemeProvider } from "@tonightly/ui-native";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("expo-router", async () => {
  const { router: r } = await import("@/src/shell/__tests__/setup");
  return { router: r, useRouter: () => r, useLocalSearchParams: () => ({}), usePathname: () => "/" };
});
vi.mock("../SearchScreen", () => ({ SearchScreen: () => <div data-testid="search-screen" /> }));

const { router } = await import("@/src/shell/__tests__/setup");
const { SearchScreen } = await import("../SearchScreen");
const { SearchEntry } = await import("../SearchEntry");

afterEach(() => cleanup());

describe("phone route to search", () => {
  it("app/search.tsx exports the search screen", async () => {
    const route = await import("../../../../app/search");
    expect(route.default).toBe(SearchScreen);
    render(<route.default />);
    expect(screen.getByTestId("search-screen")).toBeTruthy();
  });

  it("the Explore button opens /search", () => {
    const push = vi.spyOn(router, "push");
    render(<ThemeProvider theme="light" fonts="system"><SearchEntry /></ThemeProvider>);
    fireEvent.click(screen.getByTestId("open-search"));
    expect(push).toHaveBeenCalledWith("/search");
  });
});

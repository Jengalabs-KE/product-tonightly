import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Pressable, Text } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { localBookings } from "../data/booking";
import { BookingSheetHost, closeBookingSheet, openBookingSheet, type BookingItem } from "../booking";
import { PLACES } from "./fakePlanApi";
import { planHarness } from "./harness";

const env = vi.hoisted(() => ({ params: {} as Record<string, string>, net: { isConnected: true, isInternetReachable: true } }));
vi.mock("expo-router", async () => {
  const React = await import("react");
  const { router: r } = await import("@/src/shell/__tests__/setup");
  return {
    router: r,
    useRouter: () => r,
    useLocalSearchParams: () => env.params,
    useFocusEffect: (fn: () => void) => React.useEffect(fn, [fn]),
    usePathname: () => "/",
    Stack: Object.assign(() => null, { Screen: () => null }),
  };
});
vi.mock("expo-network", () => ({ useNetworkState: () => env.net }));

beforeEach(() => {
  vi.clearAllMocks();
  env.net = { isConnected: true, isInternetReachable: true };
});
afterEach(() => {
  closeBookingSheet();
  cleanup();
});

const item = (over: Partial<BookingItem> = {}): BookingItem => ({
  from: "place", venue: PLACES[0]!.name, placeId: PLACES[0]!.id, category: "food", reasons: ["Open till 11pm", "Takes groups of up to 8"], ...over,
});

describe("debug", () => {
  it("not opted in, opened from a tap", async () => {
    const h = await planHarness({ bookings: localBookings({ optedIn: () => false }) });
    render(h.wrap(<><Pressable testID="go" onPress={() => openBookingSheet(item())}><Text>go</Text></Pressable><BookingSheetHost /></>));
    fireEvent.click(screen.getByTestId("go"));
    await screen.findByTestId("booking-venue");
    expect(document.body.textContent).toContain("Open till 11pm");
  });
});

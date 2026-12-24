// A tapped notification goes through the same rule as a link: on a first open it starts at the beginning, and the
// plan waits.
import { cleanup, render, waitFor } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { router } from "./setup";

const PLAN = "/plan/3f2b8c1e-5d4a-4e6b-9c7d-1a2b3c4d5e6f";

vi.mock("expo-router", async () => {
  const { router: r } = await import("./setup");
  return { router: r, useRouter: () => r, useLocalSearchParams: () => ({}), usePathname: () => "/tonight", useFocusEffect: () => undefined, Redirect: () => null, Stack: Object.assign(() => null, { Screen: () => null }) };
});
vi.mock("../notifications", async (real) => ({
  ...(await real<object>()),
  useNotificationTaps: (onTap: (t: { path: string; notificationId: null }) => void) => {
    useEffect(() => {
      onTap({ path: PLAN, notificationId: null });
      // Once, as the real one.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
  },
}));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));
vi.mock("expo-status-bar", () => ({ StatusBar: () => null }));
vi.mock("@expo-google-fonts/bricolage-grotesque", () => ({ BricolageGrotesque_600SemiBold: 1, BricolageGrotesque_700Bold: 2, BricolageGrotesque_800ExtraBold: 3 }));
vi.mock("@expo-google-fonts/plus-jakarta-sans", () => ({ PlusJakartaSans_400Regular: 1, PlusJakartaSans_500Medium: 2, PlusJakartaSans_600SemiBold: 3, PlusJakartaSans_700Bold: 4, PlusJakartaSans_800ExtraBold: 5 }));
vi.mock("expo-linking", () => ({ openURL: vi.fn(async () => true) }));

const { RootLayout } = await import("../RootLayout");

afterEach(cleanup);

it("a tap on a first open goes to the first-open moment, not straight to the plan", async () => {
  localStorage.clear();
  render(<RootLayout />);
  await waitFor(() => expect(router.push).toHaveBeenCalledWith("/first-open"));
  expect(router.push).not.toHaveBeenCalledWith(PLAN);
  expect(localStorage.getItem("plansy.return-to")).toContain(PLAN);
});

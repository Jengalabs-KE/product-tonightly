// The app tells every sheet how much of the bottom of the screen the phone keeps for its own buttons, so a sheet's last button is never under them.
import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

vi.mock("react-native-safe-area-context", async (real) => ({ ...(await real<object>()), useSafeAreaInsets: () => ({ top: 24, bottom: 48, left: 0, right: 0 }) }));
vi.mock("expo-router", async () => {
  const { Sheet, Text } = await import("@tonightly/ui-native/v2");
  const { router } = await import("./setup");
  const Stack = () => <Sheet open title="Report a problem" onClose={() => undefined}><Text>Send report</Text></Sheet>;
  return { router, useRouter: () => router, useLocalSearchParams: () => ({}), usePathname: () => "/", useFocusEffect: () => undefined, Redirect: () => null, Stack: Object.assign(Stack, { Screen: () => null }) };
});
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));
vi.mock("expo-status-bar", () => ({ StatusBar: () => null }));
vi.mock("@expo-google-fonts/bricolage-grotesque", () => ({ BricolageGrotesque_600SemiBold: 1, BricolageGrotesque_700Bold: 2, BricolageGrotesque_800ExtraBold: 3 }));
vi.mock("@expo-google-fonts/plus-jakarta-sans", () => ({ PlusJakartaSans_400Regular: 1, PlusJakartaSans_500Medium: 2, PlusJakartaSans_600SemiBold: 3, PlusJakartaSans_700Bold: 4, PlusJakartaSans_800ExtraBold: 5 }));
vi.mock("expo-linking", () => ({ openURL: vi.fn(async () => true) }));

const { RootLayout } = await import("../RootLayout");

it("a sheet opened from any page ends above the phone's own buttons", async () => {
  render(<RootLayout />);
  await screen.findByText("Send report");
  expect(screen.getByTestId("sheet").style.paddingBottom).toBe("56px");
});

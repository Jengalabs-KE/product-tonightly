/**
 * pb6: the Appearance choice and the in-app Reduce motion switch reach both kits through AppTheme
 * (RootLayout passes them in). The phone here says light and allows motion.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { useTheme as useThemeV1 } from "@tonightly/ui-native";
import { useReducedMotion, useTheme as useThemeV2 } from "@tonightly/ui-native/v2";
import { afterEach, describe, expect, it } from "vitest";
import { Text } from "react-native";
import { AppTheme, BRAND_FONT } from "../AppTheme";

afterEach(() => cleanup());

/** Writes what both kits see into the page, so the test reads it back. */
function Probe() {
  const v1 = useThemeV1();
  const v2 = useThemeV2();
  const reduced = useReducedMotion();
  return <div data-testid="probe">{JSON.stringify({ v1: { name: v1.name, reduceMotion: v1.reduceMotion }, v2: { name: v2.name }, reduced })}</div>;
}
const read = () => JSON.parse(screen.getByTestId("probe").textContent ?? "{}") as { v1: { name: string; reduceMotion: boolean }; v2: { name: string }; reduced: boolean };

describe("AppTheme", () => {
  it("Dark draws dark in both kits even on a light phone", () => {
    render(<AppTheme theme="dark" fonts="system"><Probe /></AppTheme>);
    const out = read();
    expect(out.v1.name).toBe("dark");
    expect(out.v2.name).toBe("dark");
  });

  it("the Reduce motion switch stops motion in both kits while the phone allows it", () => {
    render(<AppTheme theme="light" fonts="system" reduceMotion><Probe /></AppTheme>);
    const out = read();
    expect(out.reduced).toBe(true);
    expect(out.v1.reduceMotion).toBe(true);
  });

  it("with the switch off, the phone decides (motion on here)", () => {
    render(<AppTheme theme="system" fonts="system"><Probe /></AppTheme>);
    const out = read();
    expect(out.reduced).toBe(false);
    expect(out.v1.reduceMotion).toBe(false);
    expect(out.v2.name).toBe("light");
  });

  it("writes in the phone's own letters, with the brand letter for the display styles alone (F21)", () => {
    const Letters = () => <Text>{JSON.stringify({ v1: useThemeV1().fonts, v2: useThemeV2().displayFont })}</Text>;
    render(<AppTheme><Letters /></AppTheme>);
    expect(JSON.parse(document.body.textContent!)).toEqual({ v1: "system", v2: BRAND_FONT });
  });
});

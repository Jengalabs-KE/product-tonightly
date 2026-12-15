/**
 * Appearance (pb6, prototype v3 `me-theme`): System, Light or Dark; the one Low data switch; Reduce motion.
 * All three are kept on this phone. The rows are kit v3 (ListGroup, ListRow with a Radio), so a choice row says
 * "selected" or "not selected".
 */
import { useRouter } from "expo-router";
import { View } from "react-native";
import { ListGroup, ListRow, NavBar, Radio } from "@/src/ui";
import { Screen } from "@/src/shell/Screen";
import { space } from "../me/kit";
import { setReduceMotion, setThemeChoice, THEME_CHOICES, useReduceMotionSwitch, useThemeChoice, type ThemeChoice } from "./appearance";
import { setLowData, useLowData } from "./lowData";

export const THEME_LABEL: Record<ThemeChoice, string> = { system: "System", light: "Light", dark: "Dark" };
const THEME_NOTE: Record<ThemeChoice, string> = {
  system: "Follows the phone",
  light: "Always light",
  dark: "Always dark",
};

export const LOW_DATA_LINE = "Photos load only when you tap them. Art and lists stay.";

export function AppearancePage() {
  const router = useRouter();
  const theme = useThemeChoice();
  const lowData = useLowData();
  const reduce = useReduceMotionSwitch();
  return (
    <Screen testID="settings-appearance-page" padded={false}>
      <NavBar title="Appearance" onBack={() => (router.canGoBack() ? router.back() : router.replace("/me"))} />
      <View style={{ gap: space.section, marginTop: space[3] }}>
        <ListGroup footer="System follows the phone's own light or dark setting. Dark is grey, never black.">
          {THEME_CHOICES.map((t) => (
            <ListRow key={t} testID={`theme-${t}`} title={THEME_LABEL[t]} subtitle={THEME_NOTE[t]} selected={theme === t}
              accessory={<Radio on={theme === t} />} onPress={() => void setThemeChoice(t)} />
          ))}
        </ListGroup>
        <ListGroup header="Data">
          <ListRow testID="appearance-low-data" title="Low data" subtitle={LOW_DATA_LINE} toggle={{ checked: lowData, onChange: (v) => void setLowData(v) }} />
        </ListGroup>
        <ListGroup header="Motion" footer={reduce ? "Motion is off in Plansy." : "Follows the phone."}>
          <ListRow testID="reduce-motion" title="Reduce motion" toggle={{ checked: reduce, onChange: (v) => void setReduceMotion(v) }} />
        </ListGroup>
      </View>
    </Screen>
  );
}

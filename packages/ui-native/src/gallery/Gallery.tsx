import type { ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { ThemeProvider, useTheme, type FontMap } from "../theme";
import { Text } from "../components/Text";
import { stories, type Story } from "./stories";
import { StoryFrame as V2StoryFrame, stories as v2Stories } from "../v2/stories";

function Frame({ story }: { story: Story }) {
  const c = useTheme().colors;
  return (
    <View testID={`story-${story.id}`} style={{ backgroundColor: c.bg, padding: 20, borderRadius: 20, borderWidth: 1, borderColor: c.line, flexGrow: 1, flexBasis: 360 }}>
      {story.render()}
    </View>
  );
}

function Body({ scroll, children }: { scroll: boolean; children: ReactNode }) {
  const style = { padding: 16, gap: 28, backgroundColor: "#FAF7F2" } as const;
  return scroll ? <ScrollView contentContainerStyle={style}>{children}</ScrollView> : <View style={style}>{children}</View>;
}

/** One story in a theme. Used by the gallery and the snapshot tests. */
export function StoryFrame({ story, theme, fonts }: { story: Story; theme: "light" | "dark"; fonts?: FontMap | "system" }) {
  return (
    <ThemeProvider theme={theme} fonts={fonts}>
      <Frame story={story} />
    </ThemeProvider>
  );
}

/**
 * Every story, light and dark side by side. Mount it on a dev-only screen in the app
 * (for example app/(dev)/kit.tsx) to check the kit on a real phone.
 */
export function Gallery({ only, fonts, scroll = true, v2 = true }: { only?: string; fonts?: FontMap | "system"; scroll?: boolean; v2?: boolean }) {
  const list = only ? stories.filter((s) => s.id === only) : stories;
  // The v2 kit's stories follow the v1 ones (?story=v2-<id> shows one of them alone).
  const v2List = !v2 ? [] : only ? v2Stories.filter((s) => `v2-${s.id}` === only) : v2Stories;
  return (
    <ThemeProvider theme="light" fonts={fonts}>
      <Body scroll={scroll}>
        <View style={{ gap: 6 }}>
          <Text variant="title-1">Tonightly native kit</Text>
          <Text variant="body" color="text-2">Every component in light and dark. Turn up the phone's text size and VoiceOver or TalkBack to check them.</Text>
        </View>
        {list.map((s) => (
          <View key={s.id} nativeID={s.id} style={{ gap: 8 }}>
            <Text variant="overline" color="muted">{s.group}</Text>
            <Text variant="title-3">{s.title}</Text>
            {s.notes ? <Text variant="caption" color="muted">{s.notes}</Text> : null}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
              <StoryFrame story={s} theme="light" fonts={fonts} />
              <StoryFrame story={s} theme="dark" fonts={fonts} />
            </View>
          </View>
        ))}
        {v2List.length ? (
          <View style={{ gap: 6 }}>
            <Text variant="title-1">Kit v2 (Cobalt)</Text>
            <Text variant="body" color="text-2">The v2 stories: every button kind pressed, unpressed and disabled, and the Motion tokens with Replay.</Text>
          </View>
        ) : null}
        {v2List.map((s) => (
          <View key={s.id} nativeID={`v2-${s.id}`} style={{ gap: 8 }}>
            <Text variant="overline" color="muted">Kit v2</Text>
            <Text variant="title-3">{`${s.component} · ${s.state}`}</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
              {(["light", "dark"] as const).map((th) => (
                <View key={th} testID={`story-v2-${s.id}-${th}`} style={{ flexGrow: 1, flexBasis: 360, borderRadius: 20, overflow: "hidden" }}>
                  <V2StoryFrame story={s} theme={th} />
                </View>
              ))}
            </View>
          </View>
        ))}
      </Body>
    </ThemeProvider>
  );
}

// Stories for the Explore parts (pex40, on the v2 kit since pui30): every window, every chip state, the why line with
// 0, 1 and 2 reasons, the why sheet and the source line with and without a check time, and the time switch with
// fewer pills. The snapshot tests draw each in light and dark. All names, places and numbers are made up.
import type { ReactNode } from "react";
import { View } from "react-native";
import type { Story } from "../v2/stories";
import { EXPLORE_KINDS, EXPLORE_WINDOWS, type ExploreReason, type ExploreSource } from "./model";
import { ExploreSourceLine, KindChips, TimeSwitch, WhyLine, WhySheet } from "./ExploreParts";

const noop = () => undefined;
/** The v2 story shape: the part's name, then the state. `notes` rides in the state text. */
const story = (id: string, title: string, render: () => ReactNode, notes?: string): Story => ({ id, component: "Explore", state: notes ? `${title}. ${notes}` : title, render });

export const SAMPLE_REASONS: ExploreReason[] = [
  { code: "time.open_till", text: "Open till 23:00" },
  { code: "weather.dry", text: "Dry afternoon, good for outdoors" },
  { code: "taste.saved_similar", text: "You saved 4 rooftop bars" },
];
export const SAMPLE_SOURCES: ExploreSource[] = [
  { name: "the venue's own site", href: "https://example.com/venue", checked: "2h ago" },
  { name: "the ticket page", href: "https://example.com/tickets" },
];

export const exploreStories: Story[] = [
  ...EXPLORE_WINDOWS.map((w) =>
    story(`explore-time-${w.value}`, `Time switch: ${w.label}`, () => (
      <TimeSwitch value={w.value} onChange={noop} dayLabel={w.value === "day" ? "Sat 5 Dec" : undefined} />
    ), w.means)),
  story("explore-time-three", "Time switch: three windows (Now, Tonight, This weekend)", () => (
    <TimeSwitch value="tonight" onChange={noop} windows={["now", "tonight", "weekend"]} />
  ), "The windows prop for a screen that shows fewer than six."),
  story("explore-kinds-all", "Kind chips: all kinds", () => <KindChips value={[]} onChange={noop} />),
  ...[0, 4, 7].map((i) => {
    const k = EXPLORE_KINDS[i]!;
    return story(`explore-kinds-${k.id}`, `Kind chips: ${k.label} chosen`, () => <KindChips value={[k.id]} onChange={noop} />);
  }),
  story("explore-kinds-two", "Kind chips: two chosen", () => <KindChips value={["outdoors", "wellness"]} onChange={noop} />),
  story("explore-why-0", "Why line: no reasons", () => <WhyLine reasons={[]} onWhy={noop} />),
  story("explore-why-1", "Why line: one reason", () => <WhyLine reasons={SAMPLE_REASONS.slice(0, 1)} onWhy={noop} />),
  story("explore-why-2", "Why line: two reasons", () => <WhyLine reasons={SAMPLE_REASONS.slice(0, 2)} onWhy={noop} />),
  story("explore-why-3", "Why line: three reasons, only two shown", () => <WhyLine reasons={SAMPLE_REASONS} shared={false} personalised onWhy={noop} />),
  story("explore-why-shared", "Why line: on a shared screen", () => <WhyLine reasons={SAMPLE_REASONS.slice(1)} shared personalised onWhy={noop} />,
    "Personal reasons never show on a plan, a shared link or a group vote."),
  story("explore-sheet", "Why sheet", () => (
    <WhySheet inline open onClose={noop} reasons={SAMPLE_REASONS} sources={SAMPLE_SOURCES} shared={false} onNotForMe={noop} personalised onPersonalisedChange={noop} />
  )),
  story("explore-sheet-off", "Why sheet: personalisation off", () => (
    <WhySheet inline open onClose={noop} reasons={SAMPLE_REASONS} sources={SAMPLE_SOURCES} shared={false} onNotForMe={noop} personalised={false} onPersonalisedChange={noop} />
  ), "Personal reasons drop out when the switch is off."),
  story("explore-source-checked", "Source line: with a check time", () => <ExploreSourceLine source="the venue's own site" checked="2h ago" href="https://example.com/venue" />),
  story("explore-source-unchecked", "Source line: no check time", () => <ExploreSourceLine source="the ticket page" href="https://example.com/tickets" />),
  story("explore-source-nolink", "Source line: no link", () => (
    <View><ExploreSourceLine source="Overture Maps" checked="yesterday" /></View>
  )),
];

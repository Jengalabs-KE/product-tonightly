import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { Tag } from "./base";
import { Chip, ChipRow, ErrorState, Field, Notice, OfflineBar, PLAN_STEPS_FULL, Segmented, StepBar, Stepper, Switch, Toast } from "./controls";
import { tokens } from "./tokens";

/* Stories for the kit controls and states (UI plan row pui29): one per part per state. Fixtures only.
 * Kept in their own file, like the other part stories; add them to a gallery next to `stories` when a screen needs them. */

/** The same shape as `Story` in stories.tsx, written here so this file stands alone. */
type Story = { id: string; component: string; state: string; render: () => ReactNode };

const s = (component: string, state: string, render: () => ReactNode): Story => ({ id: `${component}-${state}`, component, state, render });
const noop = () => undefined;
const pad = (children: ReactNode) => <View style={{ padding: tokens.space[4], gap: tokens.space[3] }}>{children}</View>;

function Seg({ size }: { size?: "sm" }) {
  const [v, setV] = useState<"plans" | "crews">("plans");
  return <Segmented label="Show" value={v} onChange={setV} size={size} options={[{ value: "plans", label: "Plans" }, { value: "crews", label: "Crews" }]} />;
}
function Step({ start, min, max }: { start: number; min?: number; max?: number }) {
  const [v, setV] = useState(start);
  return <Stepper label="Group size" value={v} onChange={setV} min={min} max={max} format={(n) => `${n} people`} />;
}
function Sw({ on, disabled }: { on: boolean; disabled?: boolean }) {
  const [v, setV] = useState(on);
  return <Switch label="Thursday weekend ideas" description="One note a week, Thursday at noon" checked={v} onChange={setV} disabled={disabled} />;
}

export const controlsStories: Story[] = [
  s("Chip", "default", () => pad(<ChipRow label="Kinds"><Chip onPress={noop}>Places</Chip><Chip onPress={noop} icon="music-notes">Live music</Chip></ChipRow>)),
  s("Chip", "selected", () => pad(<ChipRow label="Kinds"><Chip selected onPress={noop}>Places</Chip><Chip onPress={noop}>Events</Chip></ChipRow>)),
  s("Chip", "multi", () => pad(<ChipRow label="Diet"><Chip selected check onPress={noop}>Halal</Chip><Chip selected check onPress={noop}>Vegetarian</Chip><Chip check onPress={noop}>Vegan</Chip></ChipRow>)),
  s("Chip", "count", () => pad(<ChipRow label="Filters"><Chip icon="caret-down" count={2} onPress={noop}>Filters</Chip><Chip selected count={3} onPress={noop}>Open now</Chip></ChipRow>)),
  s("Chip", "small", () => pad(<ChipRow label="Travel"><Chip size="sm" selected onPress={noop}>Walk</Chip><Chip size="sm" onPress={noop}>Ride</Chip></ChipRow>)),
  s("Chip", "tilly", () => pad(<ChipRow label="Ask Tilly"><Chip tilly icon="sparkle" onPress={noop}>Good for a group of 6?</Chip></ChipRow>)),
  s("Chip", "reaction", () => pad(<ChipRow label="Reactions"><Chip react selected icon="hands-clapping" count={4} onPress={noop}>Cheers</Chip><Chip react icon="fire" count={1} onPress={noop}>Fire</Chip></ChipRow>)),
  s("Chip", "disabled", () => pad(<ChipRow label="Kinds"><Chip disabled>Sold out</Chip></ChipRow>)),
  s("ChipRow", "scroll", () => <ChipRow scroll label="Kinds">{["Places", "Events", "Things to do", "Bars", "Live music"].map((k, i) => <Chip key={k} selected={i === 0} onPress={noop}>{k}</Chip>)}</ChipRow>),

  s("Segmented", "default", () => pad(<Seg />)),
  s("Segmented", "small", () => pad(<Seg size="sm" />)),

  s("Field", "default", () => pad(<Field label="Plan name" placeholder="Friday dinner" hint="Your crew sees this" />)),
  s("Field", "filled", () => pad(<Field label="Plan name" defaultValue="Friday dinner" icon="pencil-simple-line" />)),
  s("Field", "error", () => pad(<Field label="Your number" defaultValue="0712" error="That number looks short. Check it and try again." />)),
  s("Field", "disabled", () => pad(<Field label="Venue" defaultValue="Lantern House" disabled />)),
  s("Field", "multiline", () => pad(<Field label="Note to the venue" multiline placeholder="Anything they should know" />)),

  s("Switch", "off", () => pad(<Sw on={false} />)),
  s("Switch", "on", () => pad(<Sw on />)),
  s("Switch", "disabled", () => pad(<Sw on={false} disabled />)),

  s("Stepper", "default", () => pad(<Step start={4} min={2} max={20} />)),
  s("Stepper", "min", () => pad(<Step start={2} min={2} max={20} />)),
  s("Stepper", "max", () => pad(<Step start={20} min={2} max={20} />)),

  s("Notice", "plain", () => pad(<Notice>Only your crew sees this plan.</Notice>)),
  s("Notice", "info", () => pad(<Notice tone="info" icon="lock-simple" title="Private to you">Your budget cap is never shown to the crew.</Notice>)),
  s("Notice", "success", () => pad(<Notice tone="success" title="Sent to the venue">We'll tell you as soon as they answer.</Notice>)),
  s("Notice", "warning", () => pad(<Notice tone="warning" title="Hours may be out of date">Last checked 9 days ago.</Notice>)),
  s("Notice", "error", () => pad(<Notice tone="error" title="Couldn't send" action="Try again" onAction={noop}>The venue's line didn't answer.</Notice>)),
  s("Notice", "tilly", () => pad(<Notice tone="tilly">Fits everyone: halal, under KES 2,500 each, 10 minutes from all of you.</Notice>)),

  s("ErrorState", "default", () => <ErrorState onAction={noop} />),
  s("ErrorState", "kind", () => <ErrorState kind="network" onAction={noop} />),
  s("ErrorState", "custom", () => <ErrorState title="Couldn't load Explore" body="Try again." icon="compass" actions={["Try again", "Go to Today"]} onAction={noop} />),
  s("ErrorState", "no-action", () => <ErrorState kind="broke" />),

  s("OfflineBar", "default", () => pad(<OfflineBar text="You're offline. Showing what was saved at 6:12pm." onRetry={noop} />)),
  s("OfflineBar", "no-retry", () => pad(<OfflineBar />)),

  s("Toast", "default", () => pad(<Toast inline>Saved to Want to go</Toast>)),
  s("Toast", "action", () => pad(<Toast inline action="Undo" onAction={noop}>Hidden from your suggestions</Toast>)),
  s("Toast", "no-icon", () => pad(<Toast inline icon={null}>Link copied</Toast>)),

  s("StepBar", "simple", () => pad(<StepBar current={1} />)),
  s("StepBar", "full", () => pad(<StepBar current={2} steps={PLAN_STEPS_FULL} />)),
  s("StepBar", "sub", () => pad(<StepBar current={0} steps={[["Picks", "by 6pm"], ["It's on", "8pm"], ["Booked", "Lantern"]]} />)),
  s("StepBar", "locked", () => pad(<StepBar current={1} steps={["Level 1", "Level 2", "Level 3", "Level 4"]} locked={[2, 3]} label="Levels" />)),

  s("Tag", "pri", () => pad(<Tag kind="pri">New</Tag>)),
  s("Tag", "warning", () => pad(<Tag kind="warning" icon="warning">Unconfirmed</Tag>)),
];

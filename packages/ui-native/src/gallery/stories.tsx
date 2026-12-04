// Gallery stories: every component, as used on the prototype screens.
// Each story renders in light and dark in the gallery and in the snapshot tests.
// All names, venues and numbers are made up.
import { useState, type ReactNode } from "react";
import { View } from "react-native";
import {
  AppIcon, AskBar, Avatar, AvatarStack, Badge, Button, Chip, ChipRow, Countdown, CredentialMark, CrewArt, EmptyState, ErrorState,
  EventCard, Freshness, HuddleVote, Icon, IconButton, Illustration, Mark, MyBubble, Notice, PitchCounter, PlaceCard, PlanCard,
  RoundVoteButtons, SegmentedControl, Sheet, SourceLine, Stamp, SwipeCard, TabBar, TakeCard, Text, TextField, TillyAvatar,
  TillyBubble, TimeRangeSlider, Toggle, TrackerSteps, TrustLabel, Wordmark, type Vote,
} from "../components";
import { GradientFill } from "../components/Gradient";
import { useTheme } from "../theme";
import type { ThemeColors } from "../tokens/extra";
import { ART_KINDS } from "../art/svg";
import { CUSTOM_ICONS } from "../icons/custom";

export type Story = { id: string; group: string; title: string; notes?: string; render: () => ReactNode };

const NOW = Date.UTC(2026, 11, 4, 12, 48);
const crew = [
  { name: "Amani", voted: true }, { name: "Wanjiru", voted: true }, { name: "Kamau", voted: true },
  { name: "Brian", away: true }, { name: "Achieng", away: true },
];
const Row = ({ children, wrap = true, gap = 10 }: { children: ReactNode; wrap?: boolean; gap?: number }) => (
  <View style={{ flexDirection: "row", gap, flexWrap: wrap ? "wrap" : "nowrap", alignItems: "center" }}>{children}</View>
);
const Col = ({ children, gap = 12 }: { children: ReactNode; gap?: number }) => <View style={{ gap }}>{children}</View>;
function Swatch({ k }: { k: keyof ThemeColors }) {
  const c = useTheme().colors;
  return (
    <View style={{ width: 96 }}>
      <View style={{ height: 44, borderRadius: 12, backgroundColor: c[k], borderWidth: 1, borderColor: c.line }} />
      <Text variant="caption" color="muted">{k}</Text>
    </View>
  );
}
function PrimaryIcon({ name }: { name: Parameters<typeof Icon>[0]["name"] }) {
  return <Icon name={name} size={24} weight="fill" color={useTheme().colors["primary-text"]} />;
}
const Dark = ({ children }: { children: ReactNode }) => <View style={{ backgroundColor: "#2A2140", padding: 8, borderRadius: 12, flexDirection: "row", gap: 6, alignSelf: "flex-start" }}>{children}</View>;

function VoteDemo({ start }: { start: Vote | null }) {
  const [v, setV] = useState<Vote | null>(start);
  return <HuddleVote value={v} onChange={setV} placeName="Saffron Yard" />;
}
function SliderDemo() {
  const [v, setV] = useState<[number, number]>([19 * 60 + 30, 22 * 60]);
  return <TimeRangeSlider min={17 * 60} max={24 * 60} value={v} onChange={setV} histogram={[0.2, 0.3, 0.5, 0.8, 1, 1, 0.9, 0.8, 0.6, 0.5, 0.4, 0.3, 0.2, 0.1]} />;
}
function SegDemo() {
  const [v, setV] = useState("friends");
  return <SegmentedControl label="Feed" value={v} onChange={setV} options={[{ value: "friends", label: "Friends" }, { value: "you", label: "For you" }, { value: "near", label: "Nearby" }]} />;
}
function TabDemo() {
  const [v, setV] = useState("tonight");
  return <TabBar active={v} onChange={setV} items={[{ key: "tonight", label: "Tonight", icon: "moon-stars" }, { key: "explore", label: "Explore", icon: "compass" }, { key: "plans", label: "Plans", icon: "users-three", dot: true }, { key: "seen", label: "Seen", icon: "eyes" }, { key: "me", label: "Me", icon: "user-circle" }]} />;
}
function ToggleDemo() {
  const [a, setA] = useState(true);
  const [b, setB] = useState(false);
  return (
    <Col gap={4}>
      <Toggle checked={a} onChange={setA} label="Plan reminders" description="Push 2 hours before and when to leave" />
      <Toggle checked={b} onChange={setB} label="Low-data mode" description="Smaller photos, offline plan card" />
    </Col>
  );
}

export const stories: Story[] = [
  /* ---------- foundations ---------- */
  {
    id: "type", group: "Foundations", title: "Type scale",
    notes: "Bricolage Grotesque for display and numbers; Plus Jakarta Sans for UI. Text follows the device text size, capped at 1.3x for display and 2x for body.",
    render: () => (
      <Col gap={6}>
        <Text variant="display-xl">It's on.</Text>
        <Text variant="display">Tonight, sorted.</Text>
        <Text variant="title-1">Friday dinner</Text>
        <Text variant="title-2">Saffron Yard</Text>
        <Text variant="title-3">Tilly's picks for your crew</Text>
        <Text variant="body-lg">Suggest a spot, vote with your crew, and we'll book it.</Text>
        <Text variant="body">Halal grill. Works for everyone's diet.</Text>
        <Text variant="label">3 of 5 voted</Text>
        <Text variant="caption" color="muted">Rooftop grill · Westlands · KSh 1,800 a head</Text>
        <Text variant="overline" color="accent">Tonight · 9pm</Text>
        <Text variant="body" mono>TNL-48K2</Text>
      </Col>
    ),
  },
  {
    id: "colour", group: "Foundations", title: "Theme colours",
    notes: "Semantic colours switch with the theme. Dark is dark grey, never black.",
    render: () => (
      <Row gap={8}>
        {["bg", "surface", "surface-2", "line", "text", "text-2", "text-muted", "primary", "primary-soft", "secondary", "accent", "accent-text", "success", "warning", "error"].map((k) => (
          <Swatch key={k} k={k as keyof ThemeColors} />
        ))}
      </Row>
    ),
  },
  {
    id: "icons", group: "Foundations", title: "Icons",
    notes: "Phosphor Regular and Fill, plus the custom set drawn to the same grid: Huddle, Pitch, Stamp, Tilly.",
    render: () => (
      <Col>
        <Row gap={14}>
          {Object.keys(CUSTOM_ICONS).map((n) => (
            <View key={n} style={{ alignItems: "center", gap: 4 }}>
              <Icon name={n as keyof typeof CUSTOM_ICONS} size={28} />
              <Text variant="caption" color="muted">{n}</Text>
            </View>
          ))}
        </Row>
        <Row gap={14}>
          {(["moon-stars", "compass", "users-three", "eyes", "user-circle", "heart", "hand-palm", "sparkle", "seal-check", "timer", "magnifying-glass", "whatsapp-logo"] as const).map((n) => (
            <View key={n} style={{ flexDirection: "row", gap: 4 }}><Icon name={n} size={24} /><PrimaryIcon name={n} /></View>
          ))}
        </Row>
      </Col>
    ),
  },
  {
    id: "logo", group: "Foundations", title: "Logo and Tilly",
    render: () => (
      <Row gap={20}>
        <Mark size={56} />
        <Wordmark height={36} />
        <AppIcon size={64} />
        <TillyAvatar size={48} />
        <TillyAvatar size={32} />
      </Row>
    ),
  },
  {
    id: "illustrations", group: "Foundations", title: "Illustrations",
    notes: "Flat shapes, brand colours, one gradient each. Stand-ins until real venue photos.",
    render: () => (
      <Col>
        <Row gap={10}>
          {ART_KINDS.map((k) => (
            <Illustration key={k} kind={k} style={{ width: 132, height: 86, borderRadius: 14 }} label={k} />
          ))}
        </Row>
        <View style={{ width: 220, borderRadius: 20, overflow: "hidden", padding: 12 }}><GradientFill name="night" /><CrewArt width={196} label="A crew of friends under the moon" /></View>
      </Col>
    ),
  },

  /* ---------- actions ---------- */
  {
    id: "buttons", group: "Actions", title: "Buttons",
    notes: "52px primary: Cobalt with white text in light and dark. Small sizes get hitSlop to 44px. Disabled is grey with a muted label; a spinner shows only after 300 ms. The old glow variant draws as primary.",
    render: () => (
      <Col>
        <Row>
          <Button>Start a plan</Button>
          <Button variant="glow" icon="sparkle">Book it, Tilly</Button>
          <Button variant="secondary" icon="plus" iconWeight="bold">Pitch</Button>
          <Button variant="ghost">Not now</Button>
        </Row>
        <Row>
          <Button variant="whatsapp" icon="device-mobile">Pay KSh 2,920 with M-Pesa</Button>
          <Button variant="dark">I'll book myself</Button>
          <Button variant="danger">Cancel booking</Button>
          <Button variant="white">Vote</Button>
        </Row>
        <Row>
          <Button size="sm" variant="ghost" icon="share-fat" iconWeight="regular">Share with crew</Button>
          <Button size="xs" variant="secondary" icon="plus" iconWeight="bold">Pitch</Button>
          <Button loading>Sending</Button>
          <Button disabled>Lock my votes</Button>
        </Row>
      </Col>
    ),
  },
  {
    id: "icon-buttons", group: "Actions", title: "Icon buttons",
    notes: "40px; every icon button has a spoken label.",
    render: () => (
      <Row>
        <IconButton icon="caret-left" label="Back" />
        <IconButton icon="bell" label="Notifications" dot />
        <IconButton icon="sliders-horizontal" label="Filters" />
        <IconButton icon="share-fat" label="Share" variant="plain" />
        <IconButton icon="microphone" label="Ask by voice" variant="primary" iconWeight="fill" />
        <Dark><IconButton icon="heart" label="Save" variant="glass" /></Dark>
      </Row>
    ),
  },
  {
    id: "chips", group: "Actions", title: "Chips",
    notes: "Filter chips announce pressed state. Tilly chips run the query in one tap.",
    render: () => (
      <Col>
        <ChipRow label="Categories">
          <Chip selected icon="fork-knife">Dinner</Chip>
          <Chip selected={false} icon="music-notes">Live music</Chip>
          <Chip selected={false}>Rooftop</Chip>
          <Chip selected={false}>Under KSh 2,000</Chip>
        </ChipRow>
        <ChipRow label="Ask suggestions">
          <Chip variant="tilly">Brunch for 4 on Sunday</Chip>
          <Chip variant="tilly">Something new this week</Chip>
        </ChipRow>
        <ChipRow label="Tags">
          <Chip size="sm" variant="soft">Delicious</Chip>
          <Chip size="sm" variant="soft">Great music</Chip>
          <Chip size="sm">Slow service</Chip>
          <Chip size="sm" icon="plus">Add tag</Chip>
        </ChipRow>
      </Col>
    ),
  },
  {
    id: "toggles", group: "Actions", title: "Toggles", render: () => <ToggleDemo />,
  },

  /* ---------- inputs ---------- */
  {
    id: "fields", group: "Inputs", title: "Text fields",
    render: () => (
      <Col>
        <TextField label="Search a place to pitch" hideLabel icon="magnifying-glass" placeholder="Search a place to pitch" />
        <TextField label="Plan name" defaultValue="Friday dinner" outline hint="Your crew sees this." />
        <TextField label="Phone number" defaultValue="0712 34" outline error="That number looks short. Kenyan numbers have 10 digits." inputMode="tel" />
      </Col>
    ),
  },
  {
    id: "ask-bar", group: "Inputs", title: "Ask bar", notes: "58px, sparkle, an example query, voice in Dusk.",
    render: () => <AskBar />,
  },
  {
    id: "time-range", group: "Inputs", title: "Time-range slider",
    notes: "Two handles over the crew's availability (Flare). Each handle is a slider for screen readers: swipe up or down to move 15 minutes.",
    render: () => <SliderDemo />,
  },

  /* ---------- labels ---------- */
  {
    id: "badges", group: "Labels", title: "Badges",
    notes: "Ink text on Flare and Glow, never white. Status always carries words.",
    render: () => (
      <Row gap={8}>
        <Badge tone="new">New</Badge>
        <Badge tone="live">Live</Badge>
        <Badge tone="glow" icon="sparkle" iconWeight="fill">Tilly's pick</Badge>
        <Badge tone="glow">Deal</Badge>
        <Badge tone="dusk">Seen by 2 friends</Badge>
        <Badge tone="success" icon="check">Halal certified</Badge>
        <Badge tone="warning" icon="timer">Almost full</Badge>
        <Badge tone="error" icon="x">Closed</Badge>
        <Badge tone="promo">Partner offer</Badge>
        <Dark>
          <Badge tone="glass">Seen by 4 friends</Badge><Badge tone="white" icon="check">Fits all 5</Badge>
        </Dark>
      </Row>
    ),
  },
  {
    id: "trust", group: "Labels", title: "Trust labels, source and checked line",
    notes: "Every listing says Verified, Found or Unconfirmed, with its source and when it was last checked. Live finds are never Verified.",
    render: () => (
      <Col>
        <Row gap={8}>
          <TrustLabel kind="verified" />
          <TrustLabel kind="found" />
          <TrustLabel kind="unconfirmed" />
          <TrustLabel kind="claimed" />
          <TrustLabel kind="not-claimed" />
          <TrustLabel kind="verified-visit" />
        </Row>
        <Row gap={14}>
          <CredentialMark />
          <CredentialMark pill>Claimed and verified</CredentialMark>
        </Row>
        <Row gap={14}>
          <Freshness>Checked 2h ago</Freshness>
          <Freshness stale>Found by our team, 3 days ago</Freshness>
          <Freshness pill>Hours checked 2 days ago</Freshness>
        </Row>
        <SourceLine source="their Instagram" checked="1 day ago" href="https://example.com/source" />
        <SourceLine verb="From" source="Saffron Yard" checked="today" />
      </Col>
    ),
  },
  {
    id: "notices", group: "Labels", title: "Notices",
    render: () => (
      <Col gap={8}>
        <Notice tone="warning">2 of 14 dishes contain peanuts. Allergen data from the venue, 3 days ago.</Notice>
        <Notice tone="success">Kamau can't eat nuts, so Tilly left out the Thai place.</Notice>
        <Notice tone="dusk">Your budget is private. The crew only sees "fits budget".</Notice>
        <Notice tone="plain" icon="arrow-counter-clockwise">You can cancel any time before they confirm. Nothing is charged.</Notice>
        <Notice tone="error">The venue didn't confirm the table. You haven't been charged.</Notice>
      </Col>
    ),
  },
  {
    id: "stamps", group: "Labels", title: "Stamps",
    render: () => (
      <Row gap={14}>
        <Stamp kind="glow" icon="pencil-simple-line" label="First take" />
        <Stamp kind="dusk" icon="buildings" label="Nairobi" />
        <Stamp kind="flare" icon="crown-simple" label="Crew captain" />
        <Stamp kind="success" icon="repeat" label="Regular" />
        <Stamp kind="glow" icon="sun-horizon" label="Early bird" locked />
      </Row>
    ),
  },
  {
    id: "countdown", group: "Labels", title: "Countdown",
    notes: "Glow by default, amber under an hour. Shows the real deadline only; no fake urgency.",
    render: () => (
      <Row>
        <Countdown to={NOW + (3 * 60 + 12) * 60000} now={NOW} />
        <Countdown to={NOW + 42 * 60000} now={NOW} />
        <Countdown to={NOW + 2 * 86400000 + 3600000} now={NOW} prefix="Starts in" />
        <Countdown to={NOW - 1000} now={NOW} />
      </Row>
    ),
  },

  /* ---------- people ---------- */
  {
    id: "avatars", group: "People", title: "Avatars and avatar stack",
    render: () => (
      <Col>
        <Row>
          <Avatar name="Amani" size={38} voted />
          <Avatar name="Wanjiru" size={30} voted />
          <Avatar name="Brian" size={30} dim />
          <Avatar name="Zara" size={24} />
        </Row>
        <Row>
          <AvatarStack people={crew} />
          <AvatarStack people={[...crew, { name: "Dev" }, { name: "Halima" }, { name: "Otieno" }]} max={4} size={32} />
        </Row>
      </Col>
    ),
  },
  {
    id: "tilly", group: "People", title: "Tilly's messages",
    render: () => (
      <Col>
        <TillyBubble>I found three places with a table for 6 at 8pm. My pick: Saffron Yard. Two of you have been and loved it.</TillyBubble>
        <TillyBubble tint><Text variant="body" weight={500}>Before I book: <Text variant="body" weight={700}>6 people, Friday 8pm, Saffron Yard</Text>, no deposit. Book it?</Text></TillyBubble>
        <MyBubble>Somewhere halal in Westlands for Friday</MyBubble>
      </Col>
    ),
  },

  /* ---------- cards ---------- */
  {
    id: "place-card", group: "Cards", title: "Place card",
    render: () => (
      <Row gap={12} wrap>
        <PlaceCard name="Lantern House" meta="Rooftop grill · Westlands · KSh 1,800" art="rooftop" badges={<><Badge tone="glow" icon="sparkle" iconWeight="fill">My pick</Badge><Badge tone="glass">Seen by 2 friends</Badge></>} why="Halal grill. Works for everyone" footer={<Freshness>Hours checked 2 days ago</Freshness>} onPress={() => undefined} />
        <PlaceCard name="Kanzi Rooftop" meta="Cocktails · Kilimani · KSh 2,000" art="rooftop" artVariant={1} badges={<TrustLabel kind="unconfirmed" />} footer={<SourceLine source="their Instagram" checked="1 day ago" />} />
      </Row>
    ),
  },
  {
    id: "event-card", group: "Cards", title: "Event card",
    render: () => (
      <Row gap={12}>
        <EventCard when="Tonight · 9pm" name="Afro-house rooftop session" where="The Alchemist · Westlands" price="KSh 1,000" art="music" badges={<Badge tone="live">Live</Badge>} checked="Checked 3h ago" onSave={() => undefined} />
        <EventCard when="Sat 6 Dec · 8pm" name="Stand-up night" where="Kilimani" price="Free" art="comedy" badges={<TrustLabel kind="found" />} checked="Checked 4 days ago" stale saved onSave={() => undefined} />
      </Row>
    ),
  },
  {
    id: "take-card", group: "Cards", title: "Take card",
    render: () => (
      <View style={{ maxWidth: 360 }}>
        <TakeCard author="Wanjiru" context="Lantern House · 2h ago · with 3 friends" verifiedVisit rating={4.5} criteria="Drinks 5 · Vibe 5 · Value 4" art="rooftop"
          text="Best sunset in Westlands, hands down. Get the lamb skewers and go before 6 for a rail seat."
          reactions={[{ label: "Yummy", count: 12, icon: "fork-knife" }, { label: "Helpful", count: 4, icon: "thumbs-up" }, { label: "I want to go", icon: "bookmark-simple", on: true }]} />
      </View>
    ),
  },
  {
    id: "plan-card", group: "Cards", title: "Plan card",
    render: () => (
      <View style={{ maxWidth: 360 }}>
        <PlanCard title="Friday dinner" crew="Amani's crew" when="Fri 5 Dec · 7:30 – 10pm" deadline="Closes 6pm" people={crew} status="3 of 5 voted" actionLabel="Vote" />
      </View>
    ),
  },

  /* ---------- decide ---------- */
  {
    id: "huddle-vote", group: "Decide", title: "Huddle vote",
    notes: "A radio group. The chosen button scales to 1.03 with the bounce easing (instant with Reduce Motion).",
    render: () => (
      <Col>
        <VoteDemo start="in" />
        <VoteDemo start="maybe" />
        <VoteDemo start="pass" />
        <VoteDemo start={null} />
      </Col>
    ),
  },
  {
    id: "pitch-counter", group: "Decide", title: "Pitch counter", render: () => <PitchCounter used={1} total={2} />,
  },
  {
    id: "swipe", group: "Decide", title: "Swipe card and round buttons",
    notes: "Drag right for In, left for Pass; the stamp shows past 30%. Screen readers get In, Maybe and Pass as actions.",
    render: () => (
      <Col gap={20}>
        <SwipeCard name="Lantern House" meta="Rooftop grill · Westlands · KSh 1,800 a head" rating={4.6} art="rooftop" stamp="in"
          badge={<Badge tone="glow" icon="sparkle" iconWeight="fill">Tilly's pick</Badge>}
          reasons={[{ icon: "check-circle", text: "Halal grill. Works for everyone's diet" }, { icon: "car-simple", text: "9 – 22 min for all of you" }, { icon: "users", text: "Wanjiru and Brian have been", tone: "primary" }]} />
        <RoundVoteButtons placeName="Lantern House" />
      </Col>
    ),
  },
  {
    id: "tracker", group: "Decide", title: "Booking tracker",
    render: () => (
      <TrackerSteps steps={[
        { label: "Sent to Saffron Yard on WhatsApp", detail: "6:02pm", state: "done" },
        { label: "Seen by Saffron Yard", detail: "6:07pm", state: "done" },
        { label: "Waiting for their answer", detail: "They usually reply in about 20 min", state: "now" },
        { label: "Booked and added to calendars", state: "next" },
      ]} />
    ),
  },

  /* ---------- structure ---------- */
  { id: "tabs", group: "Structure", title: "Tab bar", notes: "Five tabs. Flare dot for unread plan activity.", render: () => <TabDemo /> },
  { id: "segmented", group: "Structure", title: "Segmented control", render: () => <SegDemo /> },
  {
    id: "sheet", group: "Structure", title: "Sheet",
    notes: "Shown inline here. In the app it is a Modal: the scrim and Android back close it.",
    render: () => (
      <Sheet open inline title="Can't make it?" onClose={() => undefined}>
        <Col gap={10}>
          <Text variant="body" color="text-2">Let the crew know. Your votes stay, and Tilly won't count you in the booking.</Text>
          <Button full>Tell the crew</Button>
          <Button full variant="ghost">I can make it</Button>
        </Col>
      </Sheet>
    ),
  },

  /* ---------- states ---------- */
  {
    id: "empty", group: "States", title: "Empty states",
    render: () => (
      <Row gap={8} wrap>
        <View style={{ width: 300 }}><EmptyState kind="no-plans" onAction={() => undefined} /></View>
        <View style={{ width: 300 }}><EmptyState kind="no-results" onAction={() => undefined} /></View>
        <View style={{ width: 300 }}><EmptyState kind="quiet-feed" /></View>
        <View style={{ width: 300 }}><EmptyState kind="blank-huddle" onAction={() => undefined} /></View>
      </Row>
    ),
  },
  {
    id: "errors", group: "States", title: "Error states",
    render: () => (
      <Row gap={8} wrap>
        <View style={{ width: 300 }}><ErrorState kind="network" onAction={() => undefined} /></View>
        <View style={{ width: 300 }}><ErrorState kind="booking-failed" onAction={() => undefined} /></View>
        <View style={{ width: 300 }}><ErrorState kind="payment-declined" onAction={() => undefined} /></View>
        <View style={{ width: 300 }}><ErrorState kind="broke" onAction={() => undefined} /></View>
      </Row>
    ),
  },
];

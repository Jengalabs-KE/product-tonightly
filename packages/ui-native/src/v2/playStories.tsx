// Stories for the play and rewards parts (decision 43): every state of every part, rendered in light and dark
// by the snapshot tests. Motion stories pass reduceMotion so both the moving and the calm version are covered.
import type { ReactNode } from "react";
import { View } from "react-native";
import {
  ChallengeCard, ChallengeFeedCard, ChallengeList, Confetti, CrewBoard, DropCard, DropStreak, Flame, FriendStreakCard, FriendsOutCard, LevelCard, LevelChip,
  NewFromFriendsPill, PlayTip, ProgressBar, ProgressRing, ReactionBar, ReactionSummary, StampBadge, StampEarned, StreakCard, WeekDots, WrappedDrop, XPChip,
} from "./playParts";
import {
  SAMPLE_BIG_CHALLENGE, SAMPLE_BOARD, SAMPLE_CHALLENGES, SAMPLE_CHALLENGES_DONE, SAMPLE_DROP_OPEN, SAMPLE_DROP_WRAPPED, SAMPLE_FRIENDS_OUT, SAMPLE_LEVEL,
  SAMPLE_REACTIONS, SAMPLE_STAMP, SAMPLE_STREAK,
} from "./playSample";
import { levelProgress } from "./play";
import { Text } from "./base";
import { tokens } from "./tokens";

type Story = { id: string; component: string; state: string; render: () => ReactNode };
const s = (component: string, state: string, render: () => ReactNode): Story => ({ id: `${component}-${state}`, component, state, render });
const noop = () => undefined;
const row = (children: ReactNode) => <View style={{ flexDirection: "row", gap: 12, alignItems: "center", flexWrap: "wrap" }}>{children}</View>;

/** Components that must each have a default, an empty and a loading story (the test checks it). */
export const PLAY_TRIAD = [
  "StreakCard", "StampEarned", "ChallengeCard", "ChallengeList", "CrewBoard", "DropCard", "ReactionBar", "FriendsOutCard", "FriendStreakCard",
  "ChallengeFeedCard", "LevelCard", "ProgressRing",
] as const;

export const playStories: Story[] = [
  s("ProgressRing", "default", () => <ProgressRing value={0.42} size={52} label="5 of 12"><Text variant="caption" weight={600}>5/12</Text></ProgressRing>),
  s("ProgressRing", "empty", () => <ProgressRing value={0} size={52} label="0 of 3"><Text variant="caption" weight={600}>0/3</Text></ProgressRing>),
  s("ProgressRing", "loading", () => <View role="progressbar" aria-busy aria-label="Loading"><ProgressRing value={0} size={52} label="Loading" /></View>),
  s("ProgressRing", "full", () => <ProgressRing value={1} size={52} label="3 of 3"><Text variant="caption" weight={600}>3/3</Text></ProgressRing>),
  s("ProgressBar", "default", () => <ProgressBar value={0.66} label="2 of 3" />),
  s("Flame", "default", () => row(<><Flame size={40} /><Flame size={40} muted /></>)),
  s("XPChip", "default", () => row(<><XPChip>+120 XP</XPChip><View style={{ backgroundColor: tokens.color.neutral["grey-900"], padding: 8 }}><XPChip glass>+300 XP</XPChip></View></>)),
  s("StampBadge", "default", () => row(<><StampBadge icon="buildings" label="Rooftop regular" /><StampBadge icon="chat-circle-text" kind="ink" /><StampBadge icon="crown-simple" kind="lock" size={34} /></>)),
  s("WeekDots", "default", () => <WeekDots weeks={SAMPLE_STREAK.weeks} />),
  s("WrappedDrop", "default", () => row(<><WrappedDrop /><WrappedDrop width={40} height={50} label="" /></>)),
  s("DropStreak", "default", () => <DropStreak days={6} />),
  s("Confetti", "default", () => <View style={{ height: 120 }}><Confetti height={120} count={20} /></View>),
  s("Confetti", "reduced-motion", () => <View style={{ height: 40 }}><Confetti height={40} reduceMotion /></View>),
  s("PlayTip", "default", () => <PlayTip icon="trend-up" title="50 XP to pass Wanjiru" body="A Take on Skyline Terrace from last night would do it." />),

  s("StreakCard", "default", () => <StreakCard streak={SAMPLE_STREAK} />),
  s("StreakCard", "empty", () => <StreakCard streak={{ ...SAMPLE_STREAK, count: 0 }} onPlan={noop} />),
  s("StreakCard", "loading", () => <StreakCard streak={null} loading />),
  s("StreakCard", "paused", () => <StreakCard streak={{ ...SAMPLE_STREAK, paused: { by: "Dev", until: "January" } }} />),

  s("StampEarned", "default", () => <StampEarned stamp={SAMPLE_STAMP} total={{ earned: 7, of: 24 }} onShare={noop} onSeeAll={noop} />),
  s("StampEarned", "empty", () => <StampEarned stamp={null} onSeeAll={noop} />),
  s("StampEarned", "loading", () => <StampEarned stamp={null} loading />),
  s("StampEarned", "reduced-motion", () => <StampEarned stamp={SAMPLE_STAMP} reduceMotion />),

  s("ChallengeCard", "default", () => <ChallengeCard challenge={SAMPLE_BIG_CHALLENGE} />),
  s("ChallengeCard", "empty", () => <ChallengeCard challenge={{ ...SAMPLE_BIG_CHALLENGE, photo: null, done: 0 }} />),
  s("ChallengeCard", "loading", () => <ChallengeCard challenge={null} loading />),
  s("ChallengeList", "default", () => <ChallengeList challenges={SAMPLE_CHALLENGES} done={SAMPLE_CHALLENGES_DONE} />),
  s("ChallengeList", "empty", () => <ChallengeList challenges={[]} />),
  s("ChallengeList", "loading", () => <ChallengeList challenges={[]} loading />),

  s("CrewBoard", "default", () => <CrewBoard rows={SAMPLE_BOARD} />),
  s("CrewBoard", "empty", () => <CrewBoard rows={SAMPLE_BOARD.map((r) => ({ ...r, xp: 0 }))} />),
  s("CrewBoard", "loading", () => <CrewBoard rows={[]} loading />),
  s("CrewBoard", "two-people", () => <CrewBoard rows={SAMPLE_BOARD.slice(0, 2)} />),

  s("DropCard", "default", () => <DropCard drop={SAMPLE_DROP_OPEN} variant="full" onAddToPlan={noop} onSend={noop} onNotForMe={noop} />),
  s("DropCard", "wrapped", () => <DropCard drop={SAMPLE_DROP_WRAPPED} />),
  s("DropCard", "ready", () => <DropCard drop={{ ...SAMPLE_DROP_WRAPPED, countdown: undefined, when: "Ready to open" }} onUnwrap={noop} />),
  s("DropCard", "empty", () => <DropCard drop={null} />),
  s("DropCard", "loading", () => <DropCard drop={null} loading />),

  s("ReactionBar", "default", () => <ReactionBar reactions={SAMPLE_REACTIONS} onToggle={noop} />),
  s("ReactionBar", "small", () => <ReactionBar size="sm" reactions={SAMPLE_REACTIONS.slice(0, 2)} onWantToGo={noop} />),
  s("ReactionBar", "empty", () => <ReactionBar reactions={[]} />),
  s("ReactionBar", "loading", () => <ReactionBar reactions={[]} loading />),
  s("ReactionSummary", "default", () => <ReactionSummary people={[{ name: "Wanjiru" }, { name: "Amani" }, { name: "Kamau" }]} count={12} />),
  s("ReactionSummary", "empty", () => <ReactionSummary people={[]} count={0} />),

  s("NewFromFriendsPill", "default", () => <NewFromFriendsPill count={3} people={[{ name: "Wanjiru" }, { name: "Kamau" }, { name: "Nia" }]} onPress={noop} />),
  s("NewFromFriendsPill", "empty", () => <View><NewFromFriendsPill count={0} /><Text variant="footnote" color="text-muted">(nothing shows at 0)</Text></View>),
  s("FriendsOutCard", "default", () => <FriendsOutCard data={SAMPLE_FRIENDS_OUT} />),
  s("FriendsOutCard", "empty", () => <FriendsOutCard data={{ count: 0, areas: "", people: [] }} />),
  s("FriendsOutCard", "loading", () => <FriendsOutCard data={null} loading />),
  s("FriendStreakCard", "default", () => <FriendStreakCard person={{ name: "Wanjiru" }} title="Wanjiru's crew hit 5 Fridays" sub={'Lantern House last Friday · "Regulars" Stamp for all 5'} cheers={8} onCheer={noop} />),
  s("FriendStreakCard", "empty", () => <FriendStreakCard person={{ name: "Nia" }} title="Nia's crew started a streak" sub="1 week · Brunch crew" cheers={0} />),
  s("FriendStreakCard", "loading", () => <FriendStreakCard person={{ name: "" }} title="" sub="" cheers={0} loading />),
  s("ChallengeFeedCard", "default", () => <ChallengeFeedCard challenge={SAMPLE_BIG_CHALLENGE} note="Kanzi Rooftop is 12 min away and you haven't been." />),
  s("ChallengeFeedCard", "empty", () => <View><ChallengeFeedCard challenge={null} /><Text variant="footnote" color="text-muted">(no challenge joined: nothing shows)</Text></View>),
  s("ChallengeFeedCard", "loading", () => <ChallengeFeedCard challenge={null} loading />),

  s("LevelChip", "default", () => <LevelChip level={7} progress={levelProgress(SAMPLE_LEVEL)} streak={3} onPress={noop} />),
  s("LevelChip", "empty", () => <LevelChip level={1} progress={0} />),
  s("LevelCard", "default", () => <LevelCard level={SAMPLE_LEVEL} />),
  s("LevelCard", "empty", () => <LevelCard level={null} />),
  s("LevelCard", "loading", () => <LevelCard level={null} loading />),

  // feed-live: the live parts in the order of the prototype screen
  s("FeedLive", "default", () => (
    <View style={{ gap: 12 }}>
      <NewFromFriendsPill count={3} people={[{ name: "Wanjiru" }, { name: "Kamau" }, { name: "Nia" }]} />
      <FriendsOutCard data={SAMPLE_FRIENDS_OUT} />
      <DropCard drop={SAMPLE_DROP_WRAPPED} />
      <ReactionBar size="sm" reactions={SAMPLE_REACTIONS.slice(0, 2)} onWantToGo={noop} />
      <FriendStreakCard person={{ name: "Wanjiru" }} title="Wanjiru's crew hit 5 Fridays" sub="Lantern House last Friday" cheers={8} />
      <ChallengeFeedCard challenge={SAMPLE_BIG_CHALLENGE} note="Kanzi Rooftop is 12 min away and you haven't been." />
    </View>
  )),
];

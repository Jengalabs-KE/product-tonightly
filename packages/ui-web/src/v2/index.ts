// Plansy UI kit for the web, at prototype v3 (approved 13 Dec 2026; plan/19 P4 step 1): brand v2 Cobalt (decision 34),
// the five tabs of decision 41, the Today feed of decision 42, and the kit v3 roles, parts and Nairobi art set.
// The import path stays "/v2" so screens move with an import line, not a rename.
// import { ThemeProvider, TodayScreen } from "@tonightly/ui-web/v2"; import "@tonightly/ui-web/v2.css";
export { tokens } from "./tokens";
export { ThemeProvider, useThemeName, type ThemeName, type ThemeProviderProps } from "./theme";
export { initials, Avatar, AvatarStack, Button, GlassButton, Icon, ICONS, Photo, Skeleton, Tag, Text, type ButtonProps, type IconName, type PhotoProps, type TagKind, type TextProps, type TypeStyle } from "./base";
export {
  CardSkeleton, EmptyState, GroupedList, LargeTitleHeader, LARGE_TITLE_COLLAPSE_AT, LoadingState, PageSkeleton, RowSkeleton, SearchField, SectionHeader, Sheet, Shelf, TabBar, TABS, useCollapsingTitle,
  type LargeTitleHeaderProps, type SheetProps, type ShelfProps, type TabBarProps, type TabItem, type TabKey,
} from "./structure";
export {
  CollectionTile, EventCard, FeedRow, PhotoCard, PlaceCard, PlanCard, TakeCard, TrendingCard,
  type CollectionTileProps, type EventCardProps, type FeedRowProps, type PhotoCardProps, type PlaceCardProps, type PlanCardProps, type TakeCardProps, type TrendingCardProps,
} from "./cards";
export {
  TILLY_MAX_PROMPTS, TILLY_PANEL_MIN_WIDTH, TILLY_PANEL_WIDTH, TillyLayout, TillyLine, TillyMark, TillyPanel, isTypingTarget, useTillyLayout, useTillyShortcut,
  type TillyLayoutMode, type TillyLayoutProps, type TillyPanelProps, type TillyState,
} from "./tilly";
export * from "./feed";
export { TodayFeed, TodayScreen, type TodayFeedProps, type TodayScreenProps } from "./today";
export { SAMPLE_CREW, SAMPLE_FEED, SAMPLE_PHOTOS, SAMPLE_PLAN } from "./sample";
export * from "./play";
export {
  ChallengeCard, ChallengeFeedCard, ChallengeList, Confetti, CrewBoard, DropCard, DropStreak, Flame, FriendStreakCard, FriendsOutCard, LevelCard, LevelChip,
  NewFromFriendsPill, PlayTip, Pop, ProgressBar, ProgressRing, ReactionBar, ReactionSummary, StampBadge, StampEarned, StreakCard, WeekDots, WrappedDrop, XPChip,
  useReducedMotion, type ChallengeCardProps, type ChallengeListProps, type CrewBoardProps, type DropCardProps, type ProgressRingProps, type ReactionBarProps,
  type StampEarnedProps, type StreakCardProps,
} from "./playParts";
export { MOTION } from "./motion";
export { pickTag, pickTags, TAG_ORDER, type PickedTag, type TagFact } from "./tags";
export {
  SAMPLE_BIG_CHALLENGE, SAMPLE_BOARD, SAMPLE_CHALLENGES, SAMPLE_CHALLENGES_DONE, SAMPLE_DROP_OPEN, SAMPLE_DROP_WRAPPED, SAMPLE_FRIENDS_OUT, SAMPLE_LEVEL,
  SAMPLE_REACTIONS, SAMPLE_STAMP, SAMPLE_STREAK,
} from "./playSample";
export {
  ExploreCard, cardReasons, cardTag,
  type ExploreCardBuzz, type ExploreCardKind, type ExploreCardProps, type ExploreCardSocial, type ExploreCardTag, type ExploreCardWarning,
} from "./exploreCard";
export { exploreCardStories } from "./exploreCardStories";
export { MAX_CARD_REASONS, shownReasons, type ExploreReason } from "../explore/model";
// good-for chips and buzz (UI plan row pui04)
export { GoodForChips, GOOD_FOR, type GoodForChipsProps, type GoodForId, type GoodForOption } from "./goodFor";
export { BuzzLine, BuzzPill, BuzzSheet, type BuzzIconKind, type BuzzLineProps, type BuzzPillProps, type BuzzSheetLike, type BuzzSheetProps, type BuzzTextLike } from "./buzz";
export { goodForBuzzStories } from "./goodForBuzzStories";
// kit controls and states the app kits lacked (UI plan row pui29); same names in both kits
export {
  ACTION_TOAST_MS, Callout, Chip, ChipRow, ErrorState, Field, Notice, OfflineBar, PLAN_STEPS, PLAN_STEPS_FULL, Segmented, StepBar, Stepper, Switch, TAP, Toast,
  type ChipProps, type ErrorStateProps, type FieldProps, type NoticeProps, type NoticeTone, type OfflineBarProps, type SegmentedProps, type Step,
  type StepBarProps, type StepperProps, type SwitchProps, type ToastProps,
} from "./controls";
export { controlsStories } from "./controlsStories";
export { contrast, passesAA, type Level } from "../a11y/contrast";
// kit v3 (prototype v3, plan/19 P4 step 1): roles, art set and the parts v3 adds; same names in both kits
export { kitV3 } from "./kitV3";
export {
  ART_NAMES, ART_SVG, ART_USE, Art, ArtCard, ArtEmptyState, Check, Dock, ICON_TILE, IconTile, ListGroup, ListRow, MatchScore, NavBar, Radio, Reason,
  type ArtCardProps, type ArtEmptyStateProps, type ArtName, type ArtProps, type IconTileColor, type ListGroupProps, type ListRowProps, type NavBarProps,
} from "./kit3";

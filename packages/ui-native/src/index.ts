// @tonightly/ui-native: Tonightly's design system for React Native (iOS and Android via Expo).
export { tokens, extra } from "./tokens/generated";
export { themeColors, type ThemeName, type ThemeColors } from "./tokens/extra";
export { ThemeProvider, useTheme, useReduceMotion, makeTheme, typeStyle, fontFor, EXPO_GOOGLE_FONTS, WEB_FONTS, type Theme, type FontMap, type ThemeProviderProps, type TypeVariant } from "./theme";
export { contrast, passesAA, composite, luminance, AA, type Level } from "./a11y/contrast";
export { pairs, type Pair } from "./a11y/pairs";
export { checkPairs, type PairResult } from "./a11y/check";
export { formatCountdown, spokenCountdown, formatClock, initialOf, avatarColor, stackColors, AVATAR_COLORS } from "./lib/format";
export { EMPTY_COPY, ERROR_COPY, type EmptyKind, type ErrorKind } from "./lib/copy";
export { shadow } from "./lib/util";
export { ART_KINDS, type ArtKind } from "./art/svg";
export { CUSTOM_ICONS, type CustomIconName } from "./icons/custom";

export { Icon, ICON_NAMES, PHOSPHOR, type IconName, type IconProps, type PhosphorName } from "./components/Icon";
export { Text, type TextProps, type TextVariant, type TextColor } from "./components/Text";
export { GradientFill, type GradientName } from "./components/Gradient";
export { Button, IconButton, type ButtonProps, type ButtonVariant, type ButtonSize, type IconButtonProps } from "./components/Button";
export { Chip, ChipRow, type ChipProps } from "./components/Chip";
export { Badge, TrustLabel, trustText, CredentialMark, Freshness, SourceLine, badgeColors, type BadgeTone, type BadgeProps, type TrustKind } from "./components/Badge";
export { Notice, Toggle, Stamp, PitchCounter, type NoticeTone, type StampKind } from "./components/Misc";
export { TextField, AskBar, type TextFieldProps, type AskBarProps } from "./components/Field";
export { Avatar, AvatarStack, type AvatarProps, type Person } from "./components/Avatar";
export { Illustration, CrewArt, Mark, Wordmark, AppIcon, TillyAvatar, type IllustrationProps } from "./components/Art";
export { TillyBubble, MyBubble, type TillyBubbleProps } from "./components/Tilly";
export { Card, PlaceCard, EventCard, TakeCard, PlanCard, Stars, type PlaceCardProps, type EventCardProps, type TakeCardProps, type PlanCardProps } from "./components/Cards";
export { Sheet, type SheetProps } from "./components/Sheet";
export { TabBar, SegmentedControl, MAIN_TABS, type TabItem } from "./components/Tabs";
export { HuddleVote, RoundVoteButtons, SwipeCard, type Vote, type Reason, type SwipeCardProps } from "./components/Huddle";
export { TimeRangeSlider, clampRange, type TimeRangeSliderProps } from "./components/TimeRangeSlider";
export { Countdown, type CountdownProps } from "./components/Countdown";
export { TrackerSteps, type TrackerStep } from "./components/Tracker";
export { EmptyState, ErrorState, type EmptyStateProps, type ErrorStateProps } from "./components/States";
export { Gallery, StoryFrame } from "./gallery/Gallery";
export { stories, type Story } from "./gallery/stories";

// Explore parts (pex40). The source line is ExploreSourceLine because SourceLine ("Found on X · checked Y") already exists.
export { TimeSwitch, KindChips, WhyLine, WhySheet, ExploreSourceLine, type TimeSwitchProps, type KindChipsProps, type WhyLineProps, type WhySheetProps, type ExploreSourceLineProps } from "./explore/ExploreParts";
export { EXPLORE_WINDOWS, EXPLORE_KINDS, MAX_CARD_REASONS, PERSONALISATION_LABEL, PERSONALISATION_HELP, PUBLIC_REASON_CODES, isPersonalReason, safeHref, shownReasons, sourceText, type ExploreWindow, type ExploreKind, type ExploreReason, type ExploreSource } from "./explore/model";
export { exploreStories } from "./explore/exploreStories";

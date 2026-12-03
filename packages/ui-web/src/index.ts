// @tonightly/ui-web: Tonightly's design system for React on the web.
// Import "@tonightly/ui-web/styles.css" once at the app root.
export { tokens } from "./tokens/generated";
export { themeColors, extra, type ThemeName, type ThemeColors } from "./tokens/extra";
export { ThemeProvider, useThemeName, useThemeColors, type ThemeProviderProps } from "./theme";
export { contrast, passesAA, composite, luminance, AA, type Level } from "./a11y/contrast";
export { pairs, type Pair } from "./a11y/pairs";
export { checkPairs, type PairResult } from "./a11y/check";
export { formatCountdown, spokenCountdown, formatClock, initialOf, avatarColor, stackColors, AVATAR_COLORS } from "./lib/format";
export { EMPTY_COPY, ERROR_COPY, type EmptyKind, type ErrorKind } from "./lib/copy";
export { ART_KINDS, type ArtKind } from "./art/svg";
export { CUSTOM_ICONS, type CustomIconName } from "./icons/custom";

export { Icon, ICON_NAMES, PHOSPHOR, type IconName, type IconProps, type PhosphorName } from "./components/Icon";
export { Text, type TextProps, type TextVariant, type TextColor } from "./components/Text";
export { Button, IconButton, type ButtonProps, type ButtonVariant, type ButtonSize, type IconButtonProps } from "./components/Button";
export { Chip, ChipRow, type ChipProps } from "./components/Chip";
export { Badge, TrustLabel, trustText, CredentialMark, Freshness, SourceLine, type BadgeTone, type BadgeProps, type TrustKind } from "./components/Badge";
export { Notice, Toggle, Stamp, PitchCounter, type NoticeTone, type StampKind } from "./components/Misc";
export { TextField, AskBar, type TextFieldProps, type AskBarProps } from "./components/Field";
export { Avatar, AvatarStack, type AvatarProps, type Person } from "./components/Avatar";
export { Illustration, CrewArt, Mark, Wordmark, AppIcon, TillyAvatar, type IllustrationProps } from "./components/Art";
export { TillyBubble, MyBubble, type TillyBubbleProps } from "./components/Tilly";
export { PlaceCard, EventCard, TakeCard, PlanCard, Stars, type PlaceCardProps, type EventCardProps, type TakeCardProps, type PlanCardProps } from "./components/Cards";
export { Sheet, type SheetProps } from "./components/Sheet";
export { TabBar, SegmentedControl, MAIN_TABS, type TabItem } from "./components/Tabs";
export { HuddleVote, RoundVoteButtons, SwipeCard, type Vote, type Reason, type SwipeCardProps } from "./components/Huddle";
export { TimeRangeSlider, type TimeRangeSliderProps } from "./components/TimeRangeSlider";
export { Countdown, type CountdownProps } from "./components/Countdown";
export { TrackerSteps, type TrackerStep } from "./components/Tracker";
export { EmptyState, ErrorState, type EmptyStateProps, type ErrorStateProps } from "./components/States";

// Explore parts (pex40). The source line is ExploreSourceLine because SourceLine ("Found on X · checked Y") already exists.
export { TimeSwitch, KindChips, WhyLine, WhySheet, ExploreSourceLine, type TimeSwitchProps, type KindChipsProps, type WhyLineProps, type WhySheetProps, type ExploreSourceLineProps } from "./explore/ExploreParts";
<<<<<<< HEAD
export { EXPLORE_WINDOWS, EXPLORE_KINDS, MAX_CARD_REASONS, PERSONALISATION_LABEL, PERSONALISATION_HELP, PUBLIC_REASON_CODES, isPersonalReason, safeHref, shownReasons, sourceText, type ExploreWindow, type ExploreKind, type ExploreReason, type ExploreSource } from "./explore/model";
=======
export { EXPLORE_WINDOWS, EXPLORE_KINDS, MAX_CARD_REASONS, PERSONALISATION_LABEL, PERSONALISATION_HELP, shownReasons, sourceText, type ExploreWindow, type ExploreKind, type ExploreReason, type ExploreSource } from "./explore/model";
>>>>>>> origin/main
export { exploreStories } from "./explore/exploreStories";

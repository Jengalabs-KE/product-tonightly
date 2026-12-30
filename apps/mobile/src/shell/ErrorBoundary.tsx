import { ErrorState, tokens, useTheme } from "@tonightly/ui-native/v2";
import { router } from "expo-router";
import { Component, type ErrorInfo, type ReactNode } from "react";
import { View } from "react-native";
import { Appear } from "@/src/ui/motion";
import { useSafeLine } from "./Shell";

type Props = { children: ReactNode; onError?: (error: Error, info: ErrorInfo) => void; fallback?: (reset: () => void) => ReactNode };

/** The error screen's words (FIX-SPEC pdes03). */
export const ERROR_SCREEN = {
  title: "Something went wrong on this screen.",
  body: "Your plans and votes are safe.",
  /** For somebody who is not signed in, or whose account waits to be deleted. */
  bodyOther: "Try again, or go back to Today.",
  actions: ["Try again", "Go to Today"],
} as const;

/** The kit's error state on the page colour: Try again (tinted) and Go to Today (plain). */
export function ErrorScreen({ onTryAgain, onToday }: { onTryAgain: () => void; onToday: () => void }) {
  const c = useTheme().colors;
  const safe = useSafeLine();
  return (
    <View style={{ flex: 1, justifyContent: "center", backgroundColor: c.bg, paddingHorizontal: tokens.space.gutter }} testID="error-boundary">
      <Appear>
        <ErrorState
          title={ERROR_SCREEN.title}
          body={safe ? ERROR_SCREEN.body : ERROR_SCREEN.bodyOther}
          actions={[...ERROR_SCREEN.actions]}
          onAction={(i) => (i === 1 ? onToday() : onTryAgain())}
        />
      </Appear>
    </View>
  );
}

/**
 * Catches a screen that crashed while drawing and offers "Try again", instead of a blank app.
 * Nothing about the error leaves the phone (no outside crash tool; docs/legal/06).
 */
export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    this.props.onError?.(error, info);
    if (typeof __DEV__ !== "undefined" && __DEV__) console.error("Screen crashed", error);
  }

  reset = () => this.setState({ failed: false });

  render() {
    if (!this.state.failed) return this.props.children;
    if (this.props.fallback) return this.props.fallback(this.reset);
    return (
      <ErrorScreen
        onTryAgain={this.reset}
        onToday={() => {
          router.replace("/tonight");
          this.reset();
        }}
      />
    );
  }
}

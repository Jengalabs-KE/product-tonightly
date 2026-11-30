import { ErrorState } from "@tonightly/ui-native";
import { router } from "expo-router";
import { Component, type ErrorInfo, type ReactNode } from "react";
import { View } from "react-native";

type Props = { children: ReactNode; onError?: (error: Error, info: ErrorInfo) => void; fallback?: (reset: () => void) => ReactNode };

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
      <View style={{ flex: 1, justifyContent: "center" }} testID="error-boundary">
        <ErrorState
          kind="broke"
          actions={["Try again", "Go to Tonight"]}
          onAction={(i) => {
            if (i === 1) router.replace("/tonight");
            this.reset();
          }}
        />
      </View>
    );
  }
}

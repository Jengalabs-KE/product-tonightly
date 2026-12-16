"use client";
// A screen that throws while drawing says so with the Explore error screen, not a blank page (pb3d). Try again draws it anew.
import { Component, type ReactNode } from "react";

type Props = { children: ReactNode; fallback: (retry: () => void) => ReactNode; resetKey: string; onError?: (e: unknown) => void };
export class ScreenBoundary extends Component<Props, { failed: boolean; key: string }> {
  state = { failed: false, key: this.props.resetKey };
  static getDerivedStateFromError() { return { failed: true }; }
  static getDerivedStateFromProps(p: Props, s: { failed: boolean; key: string }) { return p.resetKey !== s.key ? { failed: false, key: p.resetKey } : null; }
  componentDidCatch(e: unknown) { console.error("Explore screen failed to draw", e); this.props.onError?.(e); }
  render() { return this.state.failed ? this.props.fallback(() => this.setState({ failed: false })) : this.props.children; }
}

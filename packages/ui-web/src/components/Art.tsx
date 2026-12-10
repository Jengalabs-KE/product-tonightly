import type { CSSProperties, ReactNode } from "react";
import { cx, useSvgUid } from "../lib/util";
import { WORDMARK_RATIO, appIconSvg, artSvg, crewSvg, markSvg, tillySvg, wordmarkSvg, type ArtKind } from "../art/svg";

// The SVG strings are the kit's own static drawings (no user input), so injecting them is safe.

export type IllustrationProps = {
  kind: ArtKind;
  /** Colour variant, 0-2. */
  variant?: number;
  /** Describe the scene when it carries meaning; omit for decorative art (the default). */
  label?: string;
  className?: string;
  style?: CSSProperties;
  /** Badges and buttons laid over the art (top-left / top-right slots). */
  topLeft?: ReactNode;
  topRight?: ReactNode;
};

/** Brand illustration used as a stand-in for venue photos. */
export function Illustration({ kind, variant = 0, label, className, style, topLeft, topRight }: IllustrationProps) {
  const uid = useSvgUid();
  return (
    <div className={cx("tn-art", className)} style={style} {...(label ? { role: "img", "aria-label": label } : {})}>
      <span className="tn-art-svg" aria-hidden dangerouslySetInnerHTML={{ __html: artSvg(uid, kind, variant) }} />
      {topLeft ? <div className="tn-ov-tl">{topLeft}</div> : null}
      {topRight ? <div className="tn-ov-tr">{topRight}</div> : null}
    </div>
  );
}

/** A crew of friends under the moon (onboarding and empty states). */
export function CrewArt({ width = 176, label }: { width?: number; label?: string }) {
  const uid = useSvgUid();
  return (
    <span className="tn-logo" style={{ width, height: (width * 300) / 353 }} {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
      dangerouslySetInnerHTML={{ __html: crewSvg(uid) }} />
  );
}

/** The Plansy mark (the bubble p). Pass `dark` on dark backgrounds. */
export function Mark({ size = 48, dark, label = "Plansy" }: { size?: number; dark?: boolean; label?: string | null }) {
  return (
    <span className="tn-logo" style={{ width: size, height: size }} {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
      dangerouslySetInnerHTML={{ __html: markSvg(dark) }} />
  );
}

/** The drawn wordmark. Never set "Plansy" in a font as a logo. Keep it 72px wide or more (height 28). */
export function Wordmark({ height = 32, dark }: { height?: number; dark?: boolean }) {
  return (
    <span className="tn-logo" style={{ height, width: height * WORDMARK_RATIO }} role="img" aria-label="Plansy"
      dangerouslySetInnerHTML={{ __html: wordmarkSvg(dark) }} />
  );
}

export function AppIcon({ size = 64 }: { size?: number }) {
  const uid = useSvgUid();
  return <span className="tn-logo" style={{ width: size, height: size }} role="img" aria-label="Plansy app icon" dangerouslySetInnerHTML={{ __html: appIconSvg(uid) }} />;
}

/** Tilly's avatar: the moon bubble with two dot eyes on night plum. */
export function TillyAvatar({ size = 32, label = "Tilly" }: { size?: number; label?: string | null }) {
  const uid = useSvgUid();
  return (
    <span className="tn-tilly-av" style={{ width: size, height: size }} {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}>
      <span dangerouslySetInnerHTML={{ __html: tillySvg(uid) }} />
    </span>
  );
}

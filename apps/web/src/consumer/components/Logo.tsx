import Link from "next/link";
import { Wordmark } from "@tonightly/ui-web";
import { LinkWait } from "../lib/LinkWait";

/** The drawn wordmark, light or dark to match the theme, linking home. */
export function Logo({ height = 30 }: { height?: number }) {
  return (
    <Link href="/" className="c-logo" aria-label="Plansy home">
      <span className="c-only-light" aria-hidden><Wordmark height={height} /></span>
      <span className="c-only-dark" aria-hidden><Wordmark height={height} dark /></span>
      <LinkWait />
    </Link>
  );
}

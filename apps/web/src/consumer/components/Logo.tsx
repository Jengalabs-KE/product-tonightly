import Link from "next/link";
import { Wordmark } from "@tonightly/ui-web";

/** The drawn wordmark, light or dark to match the theme, linking home. */
export function Logo({ height = 30 }: { height?: number }) {
  return (
    <Link href="/" className="c-logo" aria-label="Tonightly home">
      <span className="c-only-light" aria-hidden><Wordmark height={height} /></span>
      <span className="c-only-dark" aria-hidden><Wordmark height={height} dark /></span>
    </Link>
  );
}

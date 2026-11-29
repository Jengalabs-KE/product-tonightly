import type { ReactNode } from "react";
import { cx } from "../lib/util";
import { TillyAvatar } from "./Art";

export type TillyBubbleProps = {
  children: ReactNode;
  /** Tinted variant for "Before I book" confirmations. */
  tint?: boolean;
  showName?: boolean;
  avatarSize?: number;
};

/** Tilly speaking. Tail top-left, avatar beside. */
export function TillyBubble({ children, tint, showName = true, avatarSize = 32 }: TillyBubbleProps) {
  return (
    <div className="tn-tb">
      <TillyAvatar size={avatarSize} label={null} />
      <div className="tn-grow">
        <div className={cx("tn-bub", tint && "tn-bub-tint")}>
          {showName ? <div className="tn-bub-who">Tilly</div> : <span className="tn-sr">Tilly: </span>}
          {children}
        </div>
      </div>
    </div>
  );
}

/** The person's own message in a chat with Tilly. */
export function MyBubble({ children }: { children: ReactNode }) {
  return (
    <div className="tn-me-bub">
      <span className="tn-sr">You: </span>
      {children}
    </div>
  );
}

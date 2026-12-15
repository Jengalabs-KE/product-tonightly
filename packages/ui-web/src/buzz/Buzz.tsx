import { Fire } from "../icons/phosphor-lite";
import { Button } from "../components/Button";
import { Icon } from "../components/Icon";
import { Sheet } from "../components/Sheet";
import { Text } from "../components/Text";
import type { BuzzIconKind, BuzzSheetLike, BuzzTextLike } from "./types";

/* B46 buzz (docs/product/19, card spec). A neutral pill, never the brand accent, so it never reads as an ad. */

function BuzzIcon({ kind, size = 13 }: { kind: BuzzIconKind; size?: number }) {
  if (kind === "flame") {
    return (
      <span className="tn-icon" style={{ width: size, height: size }} aria-hidden>
        <Fire size={size} weight="fill" color="currentColor" aria-hidden />
      </span>
    );
  }
  return <Icon name={kind === "ticket" ? "ticket" : "bookmark-simple"} size={size} weight="fill" />;
}

export type BuzzPillProps = {
  /** ranking.buzzText(label), or null: then nothing is drawn. Leave it null on cards marked Sold out,
   * Cancelled or Not re-checked yet (ranking.buzzAllowedWith) and inside Huddle vote cards. */
  text: BuzzTextLike | null | undefined;
  className?: string;
};

/** The label on a card, under the title line. Screen readers hear the full sentence. */
export function BuzzPill({ text, className }: BuzzPillProps) {
  if (!text) return null;
  return (
    <span className={["tn-badge", "tn-b-promo", className].filter(Boolean).join(" ")} data-buzz={text.icon}>
      <BuzzIcon kind={text.icon} />
      <span aria-hidden data-part="pill">{text.pill}</span>
      <span className="tn-sr">{text.spoken}</span>
    </span>
  );
}

export type BuzzLineProps = {
  text: BuzzTextLike | null | undefined;
  /** Opens the "Where this buzz comes from" sheet. */
  onOpen: () => void;
};

/** The detail page line under the title. Tapping it opens the sheet. */
export function BuzzLine({ text, onOpen }: BuzzLineProps) {
  if (!text) return null;
  return (
    <button type="button" className="tn-source" onClick={onOpen} aria-haspopup="dialog"
      aria-label={`${text.spoken} Where this buzz comes from`}
      style={{ background: "none", border: 0, padding: 0, cursor: "pointer", textAlign: "left" }}>
      <BuzzIcon kind={text.icon} size={15} />
      <span>{text.line}</span>
    </button>
  );
}

export type BuzzSheetProps = {
  /** ranking.buzzSheet(label, sources, now), or null: then nothing is drawn. */
  sheet: BuzzSheetLike | null | undefined;
  open: boolean;
  onClose: () => void;
  /** For Selling fast: the button to the ticket page. */
  ticketHref?: string;
  inline?: boolean;
};

/** "Where this buzz comes from": one line per family, credit links, and how it is counted. */
export function BuzzSheet({ sheet, open, onClose, ticketHref, inline }: BuzzSheetProps) {
  if (!sheet) return null;
  return (
    <Sheet open={open} title={sheet.title} onClose={onClose} inline={inline}>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <Text variant="body" as="p">{sheet.text.line}</Text>
        {sheet.ticketLine ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <Text variant="body" as="p">{sheet.ticketLine}</Text>
            {ticketHref ? (
              <a className="tn-btn tn-btn-sm" href={ticketHref} target="_blank" rel="noopener noreferrer">
                Get tickets<span className="tn-sr"> (opens in a new tab)</span>
              </a>
            ) : null}
          </div>
        ) : null}
        {sheet.families.length ? (
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {sheet.families.map((f) => (
              <li key={f.family}><Text variant="body" as="span">{f.text}</Text></li>
            ))}
          </ul>
        ) : null}
        {sheet.links.length ? (
          <ul aria-label="Sources" style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 6 }}>
            {sheet.links.map((l) => (
              <li key={`${l.url}|${l.when}`} className="tn-source">
                <span>{l.source} · {l.when}</span>
                <a href={l.url} target="_blank" rel="noopener noreferrer nofollow">
                  Open source<span className="tn-sr"> (opens in a new tab)</span>
                </a>
              </li>
            ))}
          </ul>
        ) : null}
        <Text variant="caption" color="muted" as="p">{sheet.footer}</Text>
        <Button variant="secondary" size="sm" onClick={onClose}>Done</Button>
      </div>
    </Sheet>
  );
}

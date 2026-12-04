import type { BuzzIconKind, BuzzSheetLike, BuzzTextLike } from "../buzz/types";
import { Button, Icon, Tag, Text, type IconName } from "./base";
import { GroupedList, Sheet } from "./structure";

/* Buzz on v2 tokens (docs/product/19, UI plan 2.0). The pill is the neutral `pri` tag tone (soft Cobalt fill,
 * Cobalt text): never Jacaranda, never a red or warning colour, so it never looks like an ad. The app passes
 * ranking.buzzText() and ranking.buzzSheet(); the kit draws what it is given and decides nothing about buzz.
 * No label means nothing drawn. Posts are linked, never copied: the kit fetches nothing and shows no post
 * text or image. Styles: the .bz- block in v2.css. */

export type { BuzzIconKind, BuzzSheetLike, BuzzTextLike };

const ICON: Record<BuzzIconKind, IconName> = { flame: "fire", ticket: "ticket", bookmark: "bookmark-simple" };
const iconFor = (kind: BuzzIconKind): IconName => ICON[kind] ?? "fire";

/** Only web links open. Anything else (javascript:, data:, tel:, a path, a space or control character inside) is no link. */
function webUrl(url: string | null | undefined): string | null {
  if (typeof url !== "string") return null;
  const u = url.trim();
  // Control characters: C0 (0 to 31), DEL and C1 (127 to 159).
  if (/\s/.test(u) || Array.from(u).some((ch) => ch.charCodeAt(0) < 32 || (ch.charCodeAt(0) >= 127 && ch.charCodeAt(0) <= 159))) return null;
  if (!/^https?:\/\/[^/?#]+/i.test(u)) return null;
  // The browser must be able to read it: an http or https address with a host.
  try {
    const p = new URL(u);
    return (p.protocol === "http:" || p.protocol === "https:") && p.hostname ? u : null;
  } catch {
    return null;
  }
}

export type BuzzPillProps = {
  /** ranking.buzzText(label), or null: then nothing is drawn. Leave it null on a card that shows a warning. */
  text: BuzzTextLike | null | undefined;
  /** On a photo: the kit's glass tag look. */
  onPhoto?: boolean;
  testID?: string;
};

/** The label on a card. Screen readers hear the full sentence. */
export function BuzzPill({ text, onPhoto, testID }: BuzzPillProps) {
  if (!text || !text.pill) return null;
  return (
    <span className="bz-pill" data-buzz={text.icon} data-testid={testID}>
      <span className="bz-vis" aria-hidden="true"><Tag kind={onPhoto ? "glass" : "new"} icon={iconFor(text.icon)}>{text.pill}</Tag></span>
      <span className="bz-sr">{text.spoken}</span>
    </span>
  );
}

export type BuzzLineProps = {
  text: BuzzTextLike | null | undefined;
  /** Opens the "Where this buzz comes from" sheet. */
  onOpen: () => void;
};

/** The detail page line under the title. A tap opens the sheet. */
export function BuzzLine({ text, onOpen }: BuzzLineProps) {
  if (!text || !text.line) return null;
  return (
    <button type="button" className="bz-line t-footnote" onClick={onOpen} aria-haspopup="dialog" aria-label={`${text.spoken} Where this buzz comes from`}>
      <Icon name={iconFor(text.icon)} size={15} fill />
      <span>{text.line}</span>
      <Icon name="caret-right" size={13} />
    </button>
  );
}

export type BuzzSheetProps = {
  /** ranking.buzzSheet(label, sources, now), or null: then nothing is drawn. */
  sheet: BuzzSheetLike | null | undefined;
  open: boolean;
  onClose: () => void;
  /** For Selling fast: the ticket page. Only an http or https link shows the button. */
  ticketHref?: string;
  /** Draw in the flow instead of fixed over the page (stories, tests). */
  inline?: boolean;
};

type SourceLink = BuzzSheetLike["links"][number];

/** One counted source: its name and time, and a link out when the link is a web link. */
function SourceLine({ link }: { link: SourceLink }) {
  const url = webUrl(link.url);
  return (
    <div className="bz-src">
      <Text variant="footnote" color="muted">{link.source} · {link.when}</Text>
      {url ? (
        <a className="bz-link t-label" href={url} target="_blank" rel="noopener noreferrer nofollow">
          Open source<span className="bz-sr">: {link.source} (opens in a new tab)</span>
        </a>
      ) : null}
    </div>
  );
}

/** "Where this buzz comes from": the label, one line per source family with its links, and how it is counted. */
export function BuzzSheet({ sheet, open, onClose, ticketHref, inline }: BuzzSheetProps) {
  if (!sheet) return null;
  const ticket = sheet.ticketLine ? webUrl(ticketHref) : null;
  const families = sheet.families ?? [];
  const links = sheet.links ?? [];
  const known = new Set(families.map((f) => f.family));
  const loose = links.filter((l) => !known.has(l.family));
  const rows = families.map((f) => (
    <div key={f.family} className="bz-fam" data-family={f.family}>
      <Text variant="body" as="p">{f.text}</Text>
      {links.filter((l) => l.family === f.family).map((l, i) => <SourceLine key={`${i}|${l.url}`} link={l} />)}
    </div>
  ));
  if (loose.length) {
    rows.push(<div key="|loose" className="bz-fam">{loose.map((l, i) => <SourceLine key={`${i}|${l.url}`} link={l} />)}</div>);
  }
  return (
    <Sheet open={open} title={sheet.title} onClose={onClose} inline={inline} grouped>
      <div className="bz-sheet">
        {sheet.text ? (
          <div className="bz-pad">
            <BuzzPill text={sheet.text} />
            <Text variant="body" color="2" as="p">{sheet.text.line}</Text>
          </div>
        ) : null}
        {sheet.ticketLine ? (
          <div className="bz-pad">
            <Text variant="body" as="p">{sheet.ticketLine}</Text>
            {ticket ? (
              <a className="btn sm bz-ticket" href={ticket} target="_blank" rel="noopener noreferrer">
                <Icon name="ticket" size={17} />
                <span className="t-label">Get tickets</span>
                <span className="bz-sr"> (opens in a new tab)</span>
              </a>
            ) : null}
          </div>
        ) : null}
        {rows.length ? <GroupedList inset={16}>{rows}</GroupedList> : null}
        <Text variant="footnote" color="muted" as="p" className="bz-foot">{sheet.footer}</Text>
        <div className="bz-done"><Button kind="tinted" full onClick={onClose}>Done</Button></div>
      </div>
    </Sheet>
  );
}

// One Take as a card, drawn to prototype v3 (row 3.8, `takes`): who at where, when, stars, one photo,
// the words, a dish, vibe tags as #tags, and the reactions. No hooks: pages pass `onReact` when the
// reader is signed in, and tests render it as it is.
import Link from "next/link";
import { Avatar, Badge, Chip, Stars, Text } from "@tonightly/ui-web";
import { cardView, reactionChips, type ReactionKind } from "../_lib/feed";
import type { Take } from "../_lib/takes";

export function TakeFeedCard({ take, where, why, signedIn, onReact, now, lowData, noPhoto, testId }: {
  take: Take;
  /** The place or event name; left out on the place's own page. */
  where?: string | null;
  /** Why a crew-mate you don't follow shows up ("In your crew Friday lot"). */
  why?: string | null;
  signedIn: boolean;
  onReact?: (kind: ReactionKind, on: boolean) => void;
  now?: number;
  /** Low data (Me): no photo on the card; the Take's own page still has it. */
  lowData?: boolean;
  /** No photo on the card (the place page: photos there need the author's place-page consent). */
  noPhoto?: boolean;
  testId?: string;
}) {
  const v = cardView(take, { where, now, lowData: lowData || noPhoto });
  const chips = reactionChips(take, signedIn && !!onReact);
  return (
    <article className="c-panel-flat c-stack" style={{ gap: "0.625rem" }} data-testid={testId ?? `take-card-${take.id}`}>
      <div style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}>
        <Avatar name={v.who} size={36} decorative />
        <div style={{ flex: 1, minWidth: 0 }}>
          <Text variant="label" as="p">
            {v.who}
            {v.where ? <>{" "}<span className="tn-t-caption" style={{ fontWeight: 400 }}>at</span>{" "}<Link href={v.where.href}>{v.where.name}</Link></> : null}
          </Text>
          <Text variant="caption" color="muted" as="p">{v.when}</Text>
        </div>
        <Stars value={v.stars} size={14} />
      </div>
      {v.photo ? (
        <Link href={v.href} aria-label="Open the Take" style={{ display: "block" }}>
          {/* A plain img from this site's own photo route (the content policy allows our images only). */}
          <img src={v.photo.src} alt={v.photo.alt} loading="lazy" style={{ width: "100%", height: 180, objectFit: "cover", borderRadius: "var(--radius-md)", display: "block" }} />
        </Link>
      ) : null}
      {v.statusNote ? <div><Badge tone="warning" icon="eyes">{v.statusNote}</Badge></div> : null}
      {take.isSafetyReport ? <div><Badge tone="warning" icon="warning">Safety report</Badge></div> : null}
      {v.text ? <Text variant="body" as="p" style={{ whiteSpace: "pre-line" }}><Link href={v.href} style={{ color: "inherit", textDecoration: "none" }}>{v.text}</Link></Text> : null}
      {v.dish || v.hashtags.length || v.badge ? (
        <div className="c-wrap-row" style={{ gap: "0.5rem", alignItems: "center" }}>
          {v.dish ? <Badge tone="glass" icon="fork-knife">{v.dish}</Badge> : null}
          {v.badge ? <Badge tone="success" icon="seal-check">{v.badge}</Badge> : null}
          {v.hashtags.length ? <Text variant="caption" color="muted" as="span">{v.hashtags.join(" ")}</Text> : null}
        </div>
      ) : null}
      {chips.length ? (
        <div className="c-wrap-row" role="group" aria-label="Reactions" style={{ gap: "0.375rem" }}>
          {chips.map((c) => (
            <Chip key={c.kind} size="sm" icon={c.icon} selected={c.on} disabled={!c.canTap}
              aria-label={`${c.label}${c.count ? `, ${c.count}` : ""}${c.canTap ? "" : take.mine ? " (your own Take)" : ""}`}
              onClick={c.canTap && onReact ? () => onReact(c.kind, !c.on) : undefined}>
              {c.count ? `${c.label} ${c.count}` : c.label}
            </Chip>
          ))}
        </div>
      ) : null}
      {why ? <Text variant="caption" color="muted" as="p">{why}</Text> : null}
    </article>
  );
}

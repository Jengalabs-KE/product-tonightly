// pu1b (U1 `place`, `place-2`, `place-sources`, `place-photos`, `place-bare`, `place-stale`, `place-error`):
// the place page on the full data. Every rule (checked, stale, usually open, credits, paused sources,
// missing facts) comes from buildPlaceView in @tonightly/contracts; this file only draws it.
// No review text anywhere: the place record has no room for it.
import type { ReactNode } from "react";
import Link from "next/link";
import { Badge, Illustration, Notice, Stars, Text } from "@tonightly/ui-web";
import { buildEventView, buildPlaceView, type PlaceRecord } from "@tonightly/contracts";
import { ButtonLink } from "@/src/consumer/components/links";
import { ClaimThisPage, ReportProblem } from "@/src/consumer/components/PlaceActions";
import { LinkWait } from "@/src/consumer/lib/LinkWait";
import "../explore/motion.css";
import type { U1Data } from "../_lib/u1/load";
import { CardGrow } from "../explore/CardGrow";
import { Photo } from "../explore/Photo";

type Ready = Extract<U1Data, { status: "ready" }>;
const LIST = { listStyle: "none", padding: 0, margin: 0 } as const;
const ROW = { padding: "0.6rem 1rem", gap: "1rem" } as const;
const SECTION = { marginTop: "1.25rem" } as const;

export const placeHref = (id: string, sub?: "sources" | "photos") => `/u1/places/${encodeURIComponent(id)}${sub ? `/${sub}` : ""}`;
export const eventHref = (id: string) => `/u1/events/${encodeURIComponent(id)}`;
const directions = (p: PlaceRecord) => `https://www.openstreetmap.org/search?query=${encodeURIComponent(`${p.name}, ${p.area}, Nairobi`)}`;

function find(data: U1Data, placeId: string): { data: Ready; place: PlaceRecord } | null {
  if (data.status !== "ready") return null;
  const place = data.places.find((p) => p.id === placeId);
  return place ? { data, place } : null;
}

function Group({ title, foot, children }: { title: string; foot?: ReactNode; children: ReactNode }) {
  return (
    <section style={SECTION} aria-label={title}>
      <Text variant="title-3" as="h2">{title}</Text>
      <div className="tn-card" style={{ marginTop: "0.5rem" }}>{children}</div>
      {foot ? <Text variant="caption" color="muted" as="p" style={{ marginTop: "0.4rem" }}>{foot}</Text> : null}
    </section>
  );
}

export function PlaceErrorView({ name, placeId }: { name: string | null; placeId: string }) {
  return (
    <div className="c-wrap" data-testid="place-page" data-state="place-error">
      <Link href="/trending">Back</Link>
      {name ? <Text variant="title-1" as="h1">{name}</Text> : null}
      <section role="alert" style={SECTION}>
        <Text variant="title-3" as="h2">{name ? `${name} didn't load.` : "This place didn't load."}</Text>
        <Text variant="body" color="text-2" as="p">You may be offline, or something went wrong on our side. The page isn&apos;t saved on this device yet.</Text>
        <div className="c-row" style={{ gap: "0.5rem", marginTop: "0.75rem" }}>
          <ButtonLink href={placeHref(placeId)} size="sm">Try again</ButtonLink>
          <ButtonLink href="/trending" size="sm" variant="secondary">Back to the list</ButtonLink>
        </div>
      </section>
    </div>
  );
}

/** The place page. `alert` is the decision 50 "Tell me if a table frees up" button (needs the session). */
export function PlacePageView({ data, placeId, now, alert }: { data: U1Data; placeId: string; now: Date; alert: ReactNode }) {
  const hit = find(data, placeId);
  if (!hit) return <PlaceErrorView name={null} placeId={placeId} />;
  const { place } = hit;
  const v = buildPlaceView(place, hit.data.registry, now, { offline: false, events: hit.data.events });
  const events = v.eventIds
    .map((id) => hit.data.events.find((e) => e.id === id))
    .flatMap((e) => (e ? [{ id: e.id, view: buildEventView(e, hit.data.registry, now) }] : []))
    .filter((e) => e.view !== null);
  return (
    <div className="c-wrap" data-testid="place-page" data-state={v.checked.stale ? "place-stale" : v.bareNote ? "place-bare" : "place"}>
      <Link href="/trending">Back</Link>
      <figure style={{ margin: "0.75rem 0 0" }}>
        {v.hero.kind === "photo" ? (
          <Link href={placeHref(place.id, "photos")} aria-label={`See all photos, ${v.hero.count}`} style={{ position: "relative", display: "block" }}>
            <Photo src={v.hero.url} alt={v.hero.alt} width={1200} height={900} style={{ width: "100%", height: 340, objectFit: "cover", borderRadius: "var(--radius-lg)", display: "block" }} />
            <span style={{ position: "absolute", right: 12, bottom: 12 }}><Badge tone="glass">{v.hero.count}</Badge></span>
          </Link>
        ) : (
          <div style={{ position: "relative" }}>
            <Illustration kind="cafe" />
            <span style={{ position: "absolute", left: 12, bottom: 12 }}><Badge tone="glass">{v.hero.tag}</Badge></span>
          </div>
        )}
        {v.hero.kind === "photo" ? <figcaption><Text variant="caption" color="muted" as="span">{v.hero.credit}</Text></figcaption> : null}
      </figure>

      <Text variant="title-1" as="h1" className="c-grow-to" style={{ marginTop: "0.75rem" }}>{v.name}</Text>
      <Text variant="body" color="text-2" as="p">{v.kindLine}</Text>
      <div className="c-row" style={{ gap: "0.5rem", alignItems: "center", marginTop: "0.4rem" }}>
        {v.openLine ? <Text variant="label" as="span">{v.openLine}</Text> : null}
        <Badge tone={v.checked.stale ? "warning" : "success"} icon={v.checked.stale ? "clock" : undefined}>{v.checked.text}</Badge>
      </div>
      {v.staleBanner ? <div style={{ marginTop: "0.75rem" }}><Notice tone="warning" icon="clock">{v.staleBanner}</Notice></div> : null}
      {v.bareNote ? <div style={{ marginTop: "0.75rem" }}><Notice tone="dusk">{v.bareNote}</Notice></div> : null}

      {v.rating ? (
        <section className="tn-card" style={{ ...SECTION, padding: "0.75rem 1rem" }} aria-label="Rating">
          <div className="c-row" style={{ gap: "0.5rem", alignItems: "center" }}>
            <Stars value={Number(v.rating.value)} />
            <Text variant="title-3" as="span">{v.rating.value}</Text>
            <Text variant="caption" color="muted" as="span">{v.rating.count}</Text>
          </div>
          <Text variant="caption" color="muted" as="p">{v.rating.credit}</Text>
        </section>
      ) : null}

      <div className="c-row" style={{ gap: "0.5rem", marginTop: "1rem", flexWrap: "wrap" }}>
        {v.actions.map((a) =>
          a === "Add to plan" ? <ButtonLink key={a} href="/plans/new" size="sm">Add to plan</ButtonLink>
          : a === "Book with Tilly" ? <ButtonLink key={a} href="/ask" size="sm" variant="secondary">Book with Tilly</ButtonLink>
          : <ButtonLink key={a} href={directions(place)} size="sm" variant="secondary" external>Directions</ButtonLink>,
        )}
        {v.tableAlert ? alert : null}
      </div>

      {v.hours ? (
        <Group title="Hours" foot={v.hours.foot}>
          <ul style={LIST}>
            {v.hours.rows.map((r) => (
              <li key={r.day} className="c-row-between" style={ROW} aria-current={r.today ? "date" : undefined}>
                <Text variant={r.today ? "label" : "body"} as="span">{r.day}{r.today ? " (today)" : ""}</Text>
                <Text variant={r.today ? "label" : "body"} as="span">{r.range}</Text>
              </li>
            ))}
          </ul>
        </Group>
      ) : null}

      {v.menu ? (
        <Group title="Menu and prices" foot={<>{v.menu.foot}. {v.menu.note}.</>}>
          <ul style={LIST}>
            {v.menu.items.map((i) => (
              <li key={i.item} className="c-row-between" style={ROW}><Text as="span">{i.item}</Text><Text as="span">{i.price}</Text></li>
            ))}
            {v.menu.avg ? <li className="c-row-between" style={ROW}><Text variant="label" as="span">{v.menu.avg}</Text></li> : null}
          </ul>
        </Group>
      ) : null}

      {events.length ? (
        <Group title="What's on here">
          <ul style={LIST}>
            {events.map((e) => (
              <li key={e.id}>
                <Link href={eventHref(e.id)} className="c-rowlink" style={ROW}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <Text variant="label" as="span">{e.view!.name}</Text>
                    <Text variant="caption" color="muted" as="p">{e.view!.when} · {e.view!.price}</Text>
                  </div>
                  <LinkWait />
                </Link>
              </li>
            ))}
          </ul>
        </Group>
      ) : null}

      <Group title="About this page">
        <ul style={LIST}>
          <li><Link href={placeHref(place.id, "sources")} className="c-rowlink c-rowlink-words" style={ROW}>Where this comes from<LinkWait /></Link></li>
          <li><Link href={placeHref(place.id, "sources")} className="c-rowlink c-rowlink-words" style={ROW}>Something wrong?<LinkWait /></Link></li>
        </ul>
      </Group>
      <CardGrow />
    </div>
  );
}

export function PlaceSourcesView({ data, placeId, now }: { data: U1Data; placeId: string; now: Date }) {
  const hit = find(data, placeId);
  if (!hit) return <PlaceErrorView name={null} placeId={placeId} />;
  const v = buildPlaceView(hit.place, hit.data.registry, now, { offline: false });
  return (
    <div className="c-wrap" data-testid="place-sources" data-state="place-sources">
      <Link href={placeHref(placeId)}>Back to {v.name}</Link>
      <Text variant="title-1" as="h1">Where this comes from</Text>
      <Group title={v.name} foot="A venue can ask us to fix or remove its data; we act within 24 hours.">
        <ul style={LIST}>
          {v.facts.map((f) => (
            <li key={f.field} className="c-row-between" style={ROW}>
              <Text variant="label" as="span">{f.label}</Text>
              <Text variant="caption" color={f.missing ? "muted" : "text-2"} as="span">{f.missing ? <>— {f.line}</> : f.line}</Text>
            </li>
          ))}
        </ul>
      </Group>
      <div className="c-stack" style={{ marginTop: "1rem", gap: 4, alignItems: "flex-start" }}>
        <ReportProblem name={v.name} target={{ kind: "place", id: placeId }} />
        <ClaimThisPage placeId={placeId} name={v.name} />
      </div>
      <Text variant="caption" color="muted" as="p" style={{ marginTop: "1rem" }}><Link href="/sources">All our sources</Link></Text>
    </div>
  );
}

export function PlacePhotosView({ data, placeId, now }: { data: U1Data; placeId: string; now: Date }) {
  const hit = find(data, placeId);
  if (!hit) return <PlaceErrorView name={null} placeId={placeId} />;
  const v = buildPlaceView(hit.place, hit.data.registry, now, { offline: false });
  return (
    <div className="c-wrap" data-testid="place-photos" data-state="place-photos">
      <Link href={placeHref(placeId)}>Back to {v.name}</Link>
      <Text variant="title-1" as="h1">Photos of {v.name}</Text>
      {v.photos.length ? (
        <ul style={{ ...LIST, display: "grid", gap: "1rem", marginTop: "1rem" }}>
          {v.photos.map((p) => (
            <li key={p.url}>
              <figure style={{ margin: 0 }}>
                <Photo src={p.url} alt={p.alt} loading="lazy" width={1200} height={900} style={{ width: "100%", height: "auto", aspectRatio: "4 / 3", objectFit: "cover", borderRadius: "var(--radius-lg)", display: "block" }} />
                <figcaption><Text variant="caption" color="muted" as="span">{p.credit}</Text></figcaption>
              </figure>
            </li>
          ))}
        </ul>
      ) : (
        <Text variant="body" color="text-2" as="p">No photos yet.</Text>
      )}
    </div>
  );
}

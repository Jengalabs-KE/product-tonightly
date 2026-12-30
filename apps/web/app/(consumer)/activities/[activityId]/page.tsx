// A thing-to-do page (docs/product/20-explore-and-things-to-do.md): facts, sources, booking, Save, Plan this.
// The API returns listed ones only, so one that was hidden or taken down is "not found" here.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ageLabel, isMadeUpVenueName, MADE_UP_VENUE } from "@tonightly/contracts";
import { Illustration, Notice, Text } from "@tonightly/ui-web";
import { ButtonLink } from "@/src/consumer/components/links";
import { DirectionsLink, SaveButton, ShareButton, SuggestToPlan } from "@/src/consumer/components/PlaceActions";
import { artVariant, joinMeta, placeHref } from "@/src/consumer/lib/format";
import { safeHttpUrl } from "@/src/consumer/lib/safe-url";
import { orNotFound, serverApi } from "@/src/consumer/lib/server-api";
import { listedLine, DAY_PART_WORDS, thingArt, thingDuration, thingPrice } from "@/src/consumer/lib/things";

type Params = { activityId: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function load(activityId: string) {
  if (!UUID.test(activityId)) return null;
  return (await orNotFound(serverApi(0).call("getActivity", { params: { activityId } })))?.activity ?? null;
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { activityId } = await params;
  // Undefined: we could not ask. The tab must not say it is gone.
  const a = await load(activityId).catch(() => undefined);
  if (a === undefined) return { title: "Thing to do" };
  if (!a) return { title: "Not listed", robots: { index: false } };
  const description = joinMeta([a.kindName, a.placeName, a.areaName ?? "Nairobi", thingPrice(a)]);
  return {
    title: `${a.title}, ${a.areaName ?? "Nairobi"}`,
    description,
    alternates: { canonical: `/activities/${a.id}` },
    openGraph: { title: a.title, description, url: `/activities/${a.id}`, type: "website" },
  };
}

export default async function ThingPage({ params }: { params: Promise<Params> }) {
  const { activityId } = await params;
  const a = await load(activityId);
  if (!a) notFound();
  const price = thingPrice(a);
  const listed = listedLine(a.checkedAt);
  const booking = safeHttpUrl(a.bookingUrl);
  const duration = thingDuration(a);
  const plan = `/plans/new?activityId=${a.id}`;
  const group = a.groupMin && a.groupMax ? `${a.groupMin} to ${a.groupMax} people` : a.groupMin ? `At least ${a.groupMin} people` : a.groupMax ? `Up to ${a.groupMax} people` : null;

  return (
    <div className="c-wrap">
      <nav className="c-crumbs" aria-label="Breadcrumb">
        <Link href="/explore">Explore</Link>
      </nav>
      <div className="c-row-between" style={{ alignItems: "flex-end" }}>
        <div>
          <Text variant="overline" color="accent" as="p" style={{ marginTop: "0.75rem" }}>{a.kindName}</Text>
          <h1 className="c-title" style={{ marginTop: 4 }}>{a.title}</h1>
          <Text variant="body-lg" color="text-2" as="p" style={{ marginTop: 4 }}>{joinMeta([a.placeName, a.areaName, price])}</Text>
        </div>
        <div className="c-mini-actions">
          <ShareButton title={a.title} text={`${a.title} on Plansy`} />
          <SaveButton target={{ kind: "activity", activityId: a.id }} name={a.title} />
        </div>
      </div>
      <Illustration kind={thingArt(a.kind)} variant={artVariant(a.id)} className="c-event-art" />

      <div className="c-two">
        <div className="c-stack-lg">
          <Text variant="caption" color="muted" as="p">{listed ?? "Not checked yet"}</Text>
          {isMadeUpVenueName(a.placeName) ? <Text variant="label" as="p">{MADE_UP_VENUE}</Text> : null}
          {a.bookingNote ? <Notice tone="dusk">{a.bookingNote}</Notice> : null}
          <div className="c-mini-actions">
            <ButtonLink href={plan} variant="glow" size="sm" icon="users-three" className="c-phone-only">Plan this</ButtonLink>
            <SuggestToPlan target={{ kind: "activity", activityId: a.id }} name={a.title} />
            {a.location ? <DirectionsLink lat={a.location.lat} lng={a.location.lng} name={a.placeName ?? a.title} /> : null}
          </div>
          <dl className="c-facts">
            {a.placeId && a.placeName ? <div><dt>Where</dt><dd><Link href={placeHref({ id: a.placeId, name: a.placeName })}>{a.placeName}</Link></dd></div> : a.areaName ? <div><dt>Area</dt><dd>{a.areaName}</dd></div> : null}
            <div><dt>Price</dt><dd>{price}</dd></div>
            {a.dayParts.length ? <div><dt>Good for</dt><dd>{a.dayParts.map((p) => DAY_PART_WORDS[p]).join(", ")}{a.bestAt ? `. Best at ${a.bestAt}` : ""}</dd></div> : null}
            {duration ? <div><dt>Takes</dt><dd>{duration}</dd></div> : null}
            {a.bookingMethod ? <div><dt>Booking</dt><dd>{{ walk_in: "Just turn up", link: "Book online", call: "Book by phone", partner: "Book through their partner" }[a.bookingMethod]}</dd></div> : null}
            {a.setting ? <div><dt>Setting</dt><dd>{{ indoor: "Indoors", outdoor: "Outdoors", both: "Indoors and outdoors" }[a.setting]}</dd></div> : null}
            {group ? <div><dt>Group size</dt><dd>{group}</dd></div> : null}
            {a.ageLimit ? <div><dt>Age</dt><dd>{ageLabel(a.ageLimit)}</dd></div> : null}
            {a.goodWithKids !== null ? <div><dt>Children</dt><dd>{a.goodWithKids ? "Good with kids" : "Not for kids"}</dd></div> : null}
          </dl>
          {a.sources.length ? (
            <Text variant="caption" color="muted" as="p">
              Found on{" "}
              {a.sources.map((s, i) => {
                const url = safeHttpUrl(s.url);
                return (
                  <span key={`${s.name}-${i}`}>
                    {i ? ", " : ""}
                    {url ? <a href={url} target="_blank" rel="noopener noreferrer nofollow">{s.name}</a> : s.name}
                  </span>
                );
              })}
              . Check details before you go.
            </Text>
          ) : null}
        </div>
        <aside className="c-aside" aria-labelledby="go-h">
          <div className="c-panel" style={{ padding: "1.375rem" }}>
            <Text variant="title-3" as="h2" id="go-h">Go with friends</Text>
            <Text variant="caption" color="muted" as="p" style={{ marginTop: 2 }}>{price}</Text>
            <div className="c-stack" style={{ marginTop: "1rem", gap: "0.5rem" }}>
              <ButtonLink href={plan} variant="glow" icon="users-three" full>Plan this with friends</ButtonLink>
              {booking ? <ButtonLink href={booking} variant="secondary" icon="ticket" full external>Book on their page</ButtonLink> : null}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

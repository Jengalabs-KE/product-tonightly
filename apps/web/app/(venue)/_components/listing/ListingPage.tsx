"use client";
/** V4: the listing editor with its checklist. Every save publishes at once and resets the freshness date. */
import { Freshness, Icon, Notice, Text } from "@tonightly/ui-web";
import { checklist, checklistDone } from "../../_lib/checklist";
import { placePageHref } from "../../_lib/config";
import { ago } from "../../_lib/format";
import type { Listing } from "../../_lib/types";
import { useVenueSession } from "../../_lib/session";
import { useVenueArea } from "../VenueArea";
import { ButtonLink, OpensSoon, Section } from "../ui";
import { BookingMethodCard, WhatsappCard } from "./BookingCard";
import { AboutCard, ContactCard, NotesCard, TagsCard } from "./DetailsCards";
import { HoursCard, OpenStatusCard } from "./HoursCard";
import { PhotosCard } from "./PhotosCard";

export function ListingPage() {
  const { placeId, listing, listingOpen, canEdit } = useVenueArea();
  const { claimsOpen } = useVenueSession();
  return (
    <div className="v-stack">
      <div className="v-pagehead">
        <div>
          {listing ? (
            <Freshness pill stale={!listing.lastVerified}>{listing.lastVerified ? `Checked ${ago(listing.lastVerified)}` : "Not checked yet"}</Freshness>
          ) : null}
        </div>
        <ButtonLink href={placePageHref(placeId)} variant="ghost" size="sm" icon="compass" external>View your public page</ButtonLink>
      </div>
      {!canEdit ? <Notice tone="plain">You&apos;re a host here: you can see everything, but only the owner or a manager can change it.</Notice> : null}
      {listing ? <Checklist listing={listing} /> : null}
      {!listingOpen ? <OpensSoon what="Editing your hours, contact, photos and menu" /> : null}
      {listing ? (
        <div className="v-cols">
          <div className="v-col">
            <OpenStatusCard listing={listing} canEdit={canEdit} />
            <HoursCard listing={listing} canEdit={canEdit} />
            <ContactCard listing={listing} canEdit={canEdit} />
            <NotesCard listing={listing} canEdit={canEdit} />
          </div>
          <div className="v-col">
            <BookingMethodCard listing={listing} canEdit={canEdit} />
            {claimsOpen ? <WhatsappCard suggestedNumber={listing.fields.whatsapp} /> : null}
            <PhotosCard listing={listing} canEdit={canEdit} />
            <AboutCard listing={listing} canEdit={canEdit} />
            <TagsCard listing={listing} canEdit={canEdit} />
          </div>
        </div>
      ) : claimsOpen ? (
        <WhatsappCard suggestedNumber={null} />
      ) : null}
    </div>
  );
}

function Checklist({ listing }: { listing: Listing }) {
  const items = checklist(listing);
  const done = checklistDone(items);
  return (
    <Section title={done === items.length ? "Your page is complete" : "Get your page ready"} aside={<Text variant="label" color="primary">{done} of {items.length} done</Text>}
      intro={done === items.length ? "Guests see hours as old after 7 days. Confirm yours often." : "About 10 minutes. Each one helps groups pick you."}>
      <div className="v-meter" role="progressbar" aria-label="Checklist" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={done}>
        <span style={{ transform: `translateX(${(done / items.length) * 100 - 100}%)` }} />
      </div>
      <ol className="v-checklist">
        {items.map((i) => (
          <li key={i.key}>
            <a className="v-check-row" href={i.href}>
              <span className={`v-check-dot${i.done ? " v-check-done" : ""}`} aria-hidden>{i.done ? <Icon name="check" weight="bold" size={14} /> : null}</span>
              <span className="tn-grow">
                <Text variant="label" as="span" className="v-block">{i.label}<span className="tn-sr">{i.done ? ", done" : ", to do"}</span></Text>
                <Text variant="caption" color="muted" as="span">{i.detail}</Text>
              </span>
              <Icon name="caret-right" size={18} />
            </a>
          </li>
        ))}
      </ol>
    </Section>
  );
}

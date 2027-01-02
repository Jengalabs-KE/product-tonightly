"use client";
/** Contact, about and prices, tags, and parking and security notes. One save per card. */
import { useMemo, useState } from "react";
import { Button, Chip, Text, TextField } from "@tonightly/ui-web";
import { minorToShillings, parseShillings, tagLabel } from "../../_lib/format";
import { PRICE_BANDS } from "../../_lib/labels";
import { LIMITS, blankToNull, checkListing, normHandle, type FieldErrors } from "../../_lib/rules";
import { cityDate } from "../../_lib/format";
import { useVenueSession } from "../../_lib/session";
import type { Listing, UpdateListingBody } from "../../_lib/types";
import { useUnsaved } from "../../_lib/leave";
import { Check, Section, SourceNote, Status, TextArea } from "../ui";
import { useSave } from "./useSave";

function useChecked(listing: Listing) {
  const slugs = useMemo(() => listing.tagOptions.map((t) => t.slug), [listing.tagOptions]);
  return (b: UpdateListingBody): FieldErrors => checkListing(b, cityDate(), slugs);
}

type Contact = Pick<Listing["fields"], "phone" | "whatsapp" | "website" | "instagram">;
const tel = (s: string | null) => blankToNull((s ?? "").replace(/[\s()-]/g, ""));

/** Only what the person changed: a save says nothing about the other fields, which may be another source's word. */
function changedContacts(was: Contact, now: { [K in keyof Contact]: string }): UpdateListingBody {
  const body: UpdateListingBody = {};
  if (tel(now.phone) !== tel(was.phone)) body.phone = blankToNull(now.phone);
  if (tel(now.whatsapp) !== tel(was.whatsapp)) body.whatsapp = blankToNull(now.whatsapp);
  if (blankToNull(now.website) !== blankToNull(was.website ?? "")) body.website = blankToNull(now.website);
  if (normHandle(now.instagram) !== normHandle(was.instagram ?? "")) body.instagram = blankToNull(normHandle(now.instagram));
  return body;
}

export function ContactCard({ listing, canEdit }: { listing: Listing; canEdit: boolean }) {
  const f = listing.fields;
  const [phone, setPhone] = useState(f.phone ?? "");
  const [whatsapp, setWhatsapp] = useState(f.whatsapp ?? "");
  const [website, setWebsite] = useState(f.website ?? "");
  const [instagram, setInstagram] = useState(f.instagram ? `@${f.instagram}` : "");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [siteRight, setSiteRight] = useState(false);
  // The stored address changed (a confirmed one is stored whole, a source gave another one): show it, and take the tick
  // off, which was about the old one. What the person typed stays.
  const [stored, setStored] = useState(f.website);
  if (stored !== f.website) {
    setStored(f.website);
    setSiteRight(false);
    if (website === (stored ?? "")) setWebsite(f.website ?? "");
  }
  const { save, confirm, state, busy, setState } = useSave();
  const check = useChecked(listing);
  const { claimsOpen } = useVenueSession();
  const body = changedContacts(f, { phone, whatsapp, website, instagram });
  // An address we hold that nobody has checked: guests don't see it until the venue says it is right.
  const siteWaits = listing.websiteOnPage === false && f.website !== null && !("website" in body);
  const confirmSite = siteWaits && siteRight;
  useUnsaved("contact", Object.keys(body).length > 0 || confirmSite);

  async function onSave() {
    const changed = Object.keys(body).length > 0;
    const e = changed ? check(body) : {};
    setErrors(e);
    if (Object.keys(e).length) return;
    if (!changed && !confirmSite) return setState({ kind: "saved", text: "Nothing changed." });
    if (changed && !(await save(body))) return;
    if (confirmSite && (await confirm(["website"], f.website!))) setSiteRight(false);
  }

  return (
    <Section title="Contact" intro="Shown on your page. Guests call or message these numbers, so use the venue's own, not a staff member's.">
      <fieldset className="v-fieldset v-grid2" disabled={!canEdit}>
        <legend className="tn-sr">Contact details</legend>
        <TextField label="Phone" type="tel" inputMode="tel" value={phone} outline onChange={(e) => setPhone(e.target.value)} error={errors.phone} hint={<SourceNote source={listing.sources.phone} />} />
        <TextField label="WhatsApp" type="tel" inputMode="tel" value={whatsapp} outline onChange={(e) => setWhatsapp(e.target.value)} error={errors.whatsapp}
          hint={claimsOpen ? "For guests. Booking requests use the number in the WhatsApp card." : "For guests."} />
        <div className="v-stack-sm">
          <TextField label="Website" type="url" inputMode="url" placeholder="https://" value={website} outline onChange={(e) => setWebsite(e.target.value)} error={errors.website}
            hint={siteWaits ? "Not on your page yet. Check it, then save." : <SourceNote source={listing.sources.website} />} />
          {siteWaits ? <Check checked={siteRight} onChange={setSiteRight} disabled={!canEdit}>This address is right</Check> : null}
        </div>
        <TextField label="Instagram" placeholder="@yourvenue" value={instagram} outline onChange={(e) => setInstagram(e.target.value)} error={errors.instagram} hint={<SourceNote source={listing.sources.instagram} />} />
      </fieldset>
      <div className="v-save"><span className="tn-grow" /><Button size="sm" loading={busy} disabled={!canEdit} onClick={() => void onSave()}>Save contact</Button></div>
      <Status state={state} />
    </Section>
  );
}

export function AboutCard({ listing, canEdit }: { listing: Listing; canEdit: boolean }) {
  const f = listing.fields;
  const [description, setDescription] = useState(f.description ?? "");
  const [band, setBand] = useState<number | null>(f.priceBand);
  const [perHead, setPerHead] = useState(minorToShillings(f.pricePerHeadMinor));
  const [capacity, setCapacity] = useState(f.groupCapacity ? String(f.groupCapacity) : "");
  const [age, setAge] = useState(f.ageLimit ? String(f.ageLimit) : "");
  const [errors, setErrors] = useState<FieldErrors>({});
  const { save, state, busy } = useSave();
  const check = useChecked(listing);
  useUnsaved("about", description !== (f.description ?? "") || band !== f.priceBand || perHead !== minorToShillings(f.pricePerHeadMinor) || capacity !== (f.groupCapacity ? String(f.groupCapacity) : "") || age !== (f.ageLimit ? String(f.ageLimit) : ""));

  async function onSave() {
    const ph = parseShillings(perHead);
    const cap = capacity.trim() ? Number(capacity) : null;
    const ag = age.trim() ? Number(age) : null;
    const body: UpdateListingBody = { description: blankToNull(description), priceBand: band, pricePerHeadMinor: ph, groupCapacity: cap, ageLimit: ag };
    const e = check(body);
    if (Number.isNaN(ph)) e.pricePerHeadMinor = "Use whole shillings, like 1800.";
    setErrors(e);
    if (Object.keys(e).length) return;
    await save(body);
  }

  return (
    <Section title="About and prices">
      <fieldset className="v-fieldset" disabled={!canEdit}>
        <legend className="tn-sr">About and prices</legend>
        <TextArea label="Describe your venue" hint="What it's like, what it's known for. No phone numbers or prices here." max={LIMITS.description} rows={4}
          value={description} onChange={(e) => setDescription(e.target.value)} error={errors.description} />
        <div className="tn-field">
          <span className="tn-field-label" id="v-band">Price band</span>
          <div className="tn-chips" role="group" aria-labelledby="v-band">
            {PRICE_BANDS.map((p) => (
              <Chip key={p.band} selected={band === p.band} aria-pressed={band === p.band} onClick={() => setBand(band === p.band ? null : p.band)}>
                {p.hint}
              </Chip>
            ))}
          </div>
          {errors.priceBand ? <span className="tn-field-error">{errors.priceBand}</span> : null}
        </div>
        <div className="v-grid3">
          <TextField label="Usual spend a head (KSh)" inputMode="numeric" placeholder="1800" value={perHead} outline onChange={(e) => setPerHead(e.target.value)} error={errors.pricePerHeadMinor} />
          <TextField label="Largest group you seat" inputMode="numeric" placeholder="20" value={capacity} outline onChange={(e) => setCapacity(e.target.value)} error={errors.groupCapacity} />
          <TextField label="Minimum age (if any)" inputMode="numeric" placeholder="18" value={age} outline onChange={(e) => setAge(e.target.value)} error={errors.ageLimit} hint="Leave blank if everyone is welcome." />
        </div>
      </fieldset>
      <div className="v-save"><span className="tn-grow" /><Button size="sm" loading={busy} disabled={!canEdit} onClick={() => void onSave()}>Save</Button></div>
      <Status state={state} />
    </Section>
  );
}

export function TagsCard({ listing, canEdit }: { listing: Listing; canEdit: boolean }) {
  const [tags, setTags] = useState<string[]>(listing.fields.tags);
  const [error, setError] = useState<string | null>(null);
  const { save, state, busy } = useSave();
  useUnsaved("tags", [...tags].sort().join() !== [...listing.fields.tags].sort().join());
  const groups = useMemo(() => {
    const m = new Map<string, typeof listing.tagOptions>();
    for (const t of listing.tagOptions) m.set(t.group, [...(m.get(t.group) ?? []), t]);
    return [...m.entries()];
  }, [listing]);
  const toggle = (slug: string) => {
    setError(null);
    setTags((ts) => (ts.includes(slug) ? ts.filter((t) => t !== slug) : ts.length >= LIMITS.tags ? (setError(`Pick at most ${LIMITS.tags}.`), ts) : [...ts, slug]));
  };
  return (
    <Section title="What you're like" aside={<Text variant="caption" color="muted">{tags.length} of {LIMITS.tags}</Text>} intro="Pick what's true. Guests' Takes add their own tags too.">
      <fieldset className="v-fieldset" disabled={!canEdit}>
        <legend className="tn-sr">Tags</legend>
        {groups.map(([g, opts]) => (
          <div key={g} className="v-taggroup">
            <Text variant="overline" color="muted" as="p">{g.replace(/_/g, " ")}</Text>
            <div className="tn-chips">
              {opts.map((t) => (
                <Chip key={t.slug} size="sm" selected={tags.includes(t.slug)} aria-pressed={tags.includes(t.slug)} onClick={() => toggle(t.slug)}>{tagLabel(t.slug, t.label)}</Chip>
              ))}
            </div>
          </div>
        ))}
      </fieldset>
      {error ? <p className="tn-t-caption tn-c-error" role="alert">{error}</p> : null}
      <div className="v-save"><span className="tn-grow" /><Button size="sm" loading={busy} disabled={!canEdit} onClick={() => void save({ tags })}>Save tags</Button></div>
      <Status state={state} />
    </Section>
  );
}

export function NotesCard({ listing, canEdit }: { listing: Listing; canEdit: boolean }) {
  const [parking, setParking] = useState(listing.fields.parkingNote ?? "");
  const [security, setSecurity] = useState(listing.fields.securityNote ?? "");
  const { save, state, busy } = useSave();
  useUnsaved("notes", parking !== (listing.fields.parkingNote ?? "") || security !== (listing.fields.securityNote ?? ""));
  return (
    <Section title="Parking and security" intro="Groups ask about these before a night out.">
      <fieldset className="v-fieldset" disabled={!canEdit}>
        <legend className="tn-sr">Parking and security</legend>
        <TextArea label="Parking" placeholder="Secure parking for 30 cars behind the building, free for guests." max={LIMITS.note} rows={2} value={parking} onChange={(e) => setParking(e.target.value)} />
        <TextArea label="Security" placeholder="Guards at the gate from 6pm. Bag checks on Fridays." max={LIMITS.note} rows={2} value={security} onChange={(e) => setSecurity(e.target.value)} />
      </fieldset>
      <div className="v-save"><span className="tn-grow" /><Button size="sm" loading={busy} disabled={!canEdit || parking.length > LIMITS.note || security.length > LIMITS.note} onClick={() => void save({ parkingNote: blankToNull(parking), securityNote: blankToNull(security) })}>Save</Button></div>
      <Status state={state} />
    </Section>
  );
}

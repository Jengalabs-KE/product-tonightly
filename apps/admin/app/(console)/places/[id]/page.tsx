import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/src/components/ActionForm.tsx";
import { placeDetail, placeSearch, staffNames } from "@/src/server/data.ts";
import { requireStaff } from "@/src/server/session.ts";
import { formatTime, money, show } from "@/src/lib/format.ts";
import { brandWords } from "@/src/lib/brandWords.ts";
import { BOOKING_METHOD, CATEGORY, FIELD_NAME, LICENCE_CLASS, LISTING_STATUS, LOG_ACTOR, PLACE_STATUS, inWords } from "@/src/lib/words.ts";
import { specialLines, weekLines } from "@/src/lib/hours.ts";
import { PLACE_KIND_DECISIONS } from "@/src/contract/admin.ts";
import { KIND_LABELS } from "../../categories/kinds.ts";
import { hiddenByRule, websiteWord } from "@/src/lib/vouched.ts";
import { safeHttpUrl } from "../../claims/model.ts";
import { changeWords, changesOf } from "@/src/lib/history.ts";

export const metadata = { title: "Place" };

const EDIT_FIELDS: { key: string; label: string; type?: string; words?: Readonly<Record<string, string>> }[] = [
  { key: "name", label: "Name" },
  { key: "category", label: "Category", words: CATEGORY },
  { key: "subcategory", label: "Subcategory" },
  { key: "address", label: "Address" },
  { key: "phone", label: "Phone (business)" },
  { key: "whatsapp", label: "WhatsApp (business)" },
  { key: "website", label: "Website" },
  { key: "instagram", label: "Instagram" },
  { key: "status", label: "Status", words: PLACE_STATUS },
  { key: "opens_on", label: "Opens on (YYYY-MM-DD)" },
  { key: "price_band", label: "Price band (1–4)", type: "number" },
  { key: "price_per_head_minor", label: "Price per head (KSh)", type: "minor" },
  { key: "booking_method", label: "How to book", words: BOOKING_METHOD },
  { key: "group_capacity", label: "Group capacity", type: "number" },
  { key: "age_limit", label: "Age limit", type: "number" },
  { key: "hours", label: "Opening hours", type: "hours" },
  { key: "description", label: "Description (ours)" },
];

const LISTING_WORDS: Record<string, string> = { hidden: "Hidden", removed: "Removed", live: "Shown again" };
const VIA_WORDS: Record<string, string> = {
  status: "",
  report: " (report)",
  appeal: " (appeal)",
  takedown: " (takedown request)",
  merge: " (merged into another place)",
  split: " (split from the other place)",
};

/** One fact's value, as a person reads it. */
function said(field: string, v: unknown): string {
  const codes = { category: CATEGORY, status: PLACE_STATUS, booking_method: BOOKING_METHOD }[field];
  if (codes && typeof v === "string") return inWords(codes, v);
  if (field === "price_per_head_minor") return money(v as number | string | null);
  if (field === "subcategory") return inWords({}, v);
  if (field === "hours") return [weekLines(v), specialLines((v as { special?: unknown } | null)?.special)].filter(Boolean).join("\n") || show(v);
  if (field === "special_days") return specialLines(v) ?? show(v);
  if (Array.isArray(v) && v.every((x) => typeof x !== "object")) return v.map((x) => inWords({}, x)).join(", ") || "—";
  if (field === "location") return "a point on the map";
  return show(v);
}

export default async function PlacePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams?: Promise<{ dup?: string }> }) {
  const staff = await requireStaff("places");
  const { id } = await params;
  const dup = ((await searchParams)?.dup ?? "").slice(0, 80).trim();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [d, names] = await Promise.all([placeDetail(staff, id), staffNames(staff)]);
  if (!d) notFound();
  const p = d.place;
  const found = dup ? await placeSearch(staff, dup) : [];
  const matches = found.filter((x) => x.id !== id && x.listing_status !== "removed");
  const duplicates = matches.slice(0, 10);
  const who = (uid: unknown) => (typeof uid === "string" ? (names[uid] ?? `staff ${uid.slice(0, 8)}`) : "system");
  const site = websiteWord(p.website, d.values.filter((v) => v.field === "website"), d.check, who);
  const siteLink = safeHttpUrl(p.website);
  const hiddenWhy = hiddenByRule(d.hide, p.category);
  const byField = new Map<string, typeof d.values>();
  for (const v of d.values) byField.set(String(v.field), [...(byField.get(String(v.field)) ?? []), v]);

  // One list, newest first: the decisions that hid, removed or showed it again, and the other saved changes.
  // A change that only hid or showed it has its line already, with the person and the reason.
  const decided = new Set(d.trail.map((t) => Date.parse(String(t.at))));
  const changes = [
    ...d.trail.map((t) => ({
      key: `t${String(t.seq)}`,
      at: String(t.at),
      what: `${LISTING_WORDS[String(t.what)] ?? String(t.what)}${VIA_WORDS[String(t.via)] ?? ""}: ${String(t.reason ?? "no reason given")}`,
      by: who(t.actor),
    })),
    ...changesOf(d.history, p)
      .filter((c) => !(decided.has(Date.parse(c.at)) && c.fields?.every((f) => f === "listing_status")))
      .map((c) => ({
        key: c.key,
        at: c.at,
        what: changeWords(c, { status: (v) => inWords(PLACE_STATUS, v) }),
        by: c.changed_by ? who(c.changed_by) : inWords(LOG_ACTOR, c.changed_role ?? "loader"),
      })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

  return (
    <>
      <div className="spread">
        <h1>{String(p.name)}</h1>
        <div className="row">
          <span className={`badge ${p.listing_status === "live" ? "ok" : "warn"}`}>{inWords(LISTING_STATUS, p.listing_status)}</span>
          <span className="badge">{inWords(PLACE_STATUS, p.status)}</span>
          {hiddenWhy ? <span className="badge warn">hidden: no place to go out to</span> : null}
          {p.is_claimed ? <span className="badge ok">claimed by the venue</span> : null}
        </div>
      </div>
      <p className="muted small">
        {inWords(CATEGORY, p.category)} · {String(p.address ?? "no address")} · {d.area ? String(d.area.name) : "no area"} · last checked {formatTime(p.last_verified as string | null)} · ID{" "}
        <code>{String(p.id)}</code>
      </p>

      <div className="grid2">
        <section>
          <h2>Fields and where they came from</h2>
          <table className="small">
            <thead>
              <tr>
                <th>Field</th>
                <th>Value shown</th>
                <th>Sources (winner first)</th>
              </tr>
            </thead>
            <tbody>
              {[...byField.entries()].map(([field, vals]) => (
                <tr key={field}>
                  <td>{inWords(FIELD_NAME, field)}</td>
                  <td style={{ whiteSpace: "pre-line" }}>{said(field, field === "special_days" ? (p.hours as { special?: unknown } | null)?.special : p[field])}
                    {field === "website" && site.state === "not checked" ? <span className="badge warn">not checked</span> : null}
                  </td>
                  <td>
                    {vals.map((v) => {
                      const src = (Array.isArray(v.sources) ? v.sources[0] : v.sources) as { name?: string; key?: string; paused?: boolean; opted_out?: boolean } | null;
                      return (
                        <div key={String(v.id)} className={v.is_current ? undefined : "muted"}>
                          {v.is_current ? "✓ " : ""}
                          {src?.name ? brandWords(src.name) : src?.key}<span className="badge">{inWords(LICENCE_CLASS, v.licence_class)}</span>
                          {src?.paused || src?.opted_out ? <span className="badge bad">stopped</span> : null} {field === "location" ? "" : `: ${said(field, v.value)}`}{" "}
                          <span className="small muted">{formatTime(v.fetched_at as string)}</span>
                        </div>
                      );
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="small muted">Order: the venue&apos;s own answer, our checks, open data, partners, public pages, the data vendor. A staff edit is &ldquo;our check&rdquo;.</p>

          <h2>Outside IDs</h2>
          <p className="small">{d.external.length ? d.external.map((e) => `${String(e.system).replaceAll("_", " ")} ${String(e.external_id)}`).join(" · ") : "None"}</p>

          <h2>History</h2>
          <table className="small">
            <thead>
              <tr>
                <th>When</th>
                <th>Change</th>
                <th>By</th>
              </tr>
            </thead>
            <tbody>
              {changes.length === 0 ? (
                <tr>
                  <td colSpan={3} className="muted">No changes yet.</td>
                </tr>
              ) : (
                changes.map((c) => (
                  <tr key={c.key}>
                    <td>{formatTime(c.at)}</td>
                    <td>{c.what}</td>
                    <td>{c.by}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>

        <section className="stack">
          {hiddenWhy ? (
            <div className="panel" data-testid="hidden-by-rule">
              <h3>Hidden: no place to go out to</h3>
              <p className="small">The reader hid it: {hiddenWhy}. Its page opens, but no list, map, search or answer shows it. Is it a place to go out to? Say what it is, and it is shown again. The reader leaves it alone from then on. When its venue claims or edits it, or its listing is put back, it comes back with the next load.</p>
              <ActionForm action="placeKind.set" fixed={{ placeId: id }} submit="Show it as this" inline testId="rule-show">
                <div className="field">
                  <select name="kind" aria-label="What it is" defaultValue="" required>
                    <option value="" disabled>What is it?</option>
                    {PLACE_KIND_DECISIONS.map((k) => (
                      <option key={k} value={k}>{KIND_LABELS[k]}</option>
                    ))}
                  </select>
                </div>
              </ActionForm>
            </div>
          ) : null}

          {site.state !== "none" ? (
            <div className="panel" data-testid="website-check">
              <h3>Web address</h3>
              <p className="small">
                {siteLink ? <a href={siteLink} target="_blank" rel="noreferrer noopener">{siteLink}</a> : String(p.website)}{" "}
                <span className={`badge ${site.state === "not checked" ? "warn" : "ok"}`}>{site.state === "not checked" ? "not checked" : "shown"}</span>
              </p>
              <p className="small muted">{site.words}</p>
              {site.state === "not checked" && siteLink ? (
                <ActionForm action="place.websiteCheck" fixed={{ placeId: id, url: p.website, own: true }} submit="It is this place's own" inline testId="website-own">
                  <div className="field">
                    <input name="reason" required minLength={3} placeholder="What you saw (required)" aria-label="What you saw on the page" />
                  </div>
                </ActionForm>
              ) : null}
              {site.state === "checked" ? (
                <ActionForm action="place.websiteCheck" fixed={{ placeId: id, url: p.website, own: false }} submit="Stop showing it" variant="danger" inline testId="website-off">
                  <div className="field">
                    <input name="reason" required minLength={3} placeholder="Why (required)" aria-label="Why stop showing the address" />
                  </div>
                </ActionForm>
              ) : null}
            </div>
          ) : null}

          <div className="panel">
            <h3>Correct fields</h3>
            <p className="small muted">Fill only what is wrong. Saved as our own check, which beats every source except the venue&apos;s own answer.</p>
            <ActionForm action="place.edit" fixed={{ placeId: id }} submit="Save corrections" testId="place-edit">
              {EDIT_FIELDS.map((f) => (
                <div className="field" key={f.key}>
                  <label htmlFor={`f-${f.key}`}>{f.label}</label>
                  {f.words ? (
                    <select id={`f-${f.key}`} name={`changes.${f.key}`} defaultValue="">
                      <option value="">No change (now: {inWords(f.words, p[f.key])})</option>
                      {Object.entries(f.words).map(([code, words]) => (
                        <option key={code} value={code}>
                          {words}
                        </option>
                      ))}
                    </select>
                  ) : f.type === "hours" ? (
                    <>
                      <textarea id={`f-${f.key}`} name={`changes.${f.key}`} data-type="hours" data-now={p.hours ? JSON.stringify(p.hours) : undefined} rows={7}
                        placeholder={weekLines(p.hours) ?? "Mon-Thu 09:00-17:00\nFri-Sat 09:00-02:00\nSun closed"} aria-describedby="f-hours-how" />
                      <div className="small muted" id="f-hours-how">
                        One day or run of days a line, such as “Mon-Thu 09:00-17:00” or “Sun closed”.{" "}
                        {weekLines(p.hours) ? "A day you leave out keeps its hours." : "Give every day."}
                      </div>
                    </>
                  ) : (
                    <input id={`f-${f.key}`} name={`changes.${f.key}`} data-type={f.type} placeholder={f.key === "price_per_head_minor" ? money(p[f.key] as number) : show(p[f.key])} />
                  )}
                </div>
              ))}
              <div className="field">
                <label htmlFor="f-reason">Why (optional)</label>
                <input id="f-reason" name="reason" placeholder="For example: called the venue" />
              </div>
            </ActionForm>
          </div>

          <div className="panel">
            <h3>Merge a duplicate into this place</h3>
            <form className="inline-form" style={{ marginBottom: 8 }}>
              <div className="field">
                <label htmlFor="m-find">Find the duplicate by name</label>
                <input id="m-find" name="dup" defaultValue={dup} required />
              </div>
              <button type="submit">Find</button>
            </form>
            {dup && duplicates.length === 0 ? <p className="small muted">No other place matches.</p> : null}
            {duplicates.map((x) => (
              <div key={String(x.id)} className="small" style={{ marginBottom: 10 }} data-testid="duplicate">
                <Link href={`/places/${String(x.id)}`}>{String(x.name)}</Link> · {String(x.address ?? "no address")} · {inWords(LISTING_STATUS, x.listing_status)}
                <ActionForm action="merge.create" fixed={{ kind: "place", keptId: id, mergedId: x.id }} submit="Merge this one in" inline
                  confirm={`Merge “${String(x.name)}” into “${String(p.name)}”? It will be hidden.`}>
                  <div className="field">
                    <input name="reason" required minLength={3} placeholder="Why (required)" aria-label={`Why merge ${String(x.name)}`} />
                  </div>
                </ActionForm>
              </div>
            ))}
            {matches.length > duplicates.length || found.length >= 50 ? <p className="small muted">These are the first {duplicates.length}. Type more of the name. If that is the whole name, give the ID below.</p> : null}
            <p className="small muted">Or give its ID:</p>
            <ActionForm action="merge.create" fixed={{ kind: "place", keptId: id }} submit="Merge into this one" confirm="Merge the other place into this one? It will be hidden.">
              <div className="field">
                <label htmlFor="m-id">ID of the duplicate</label>
                <input id="m-id" name="mergedId" required pattern="[0-9a-fA-F\-]{36}" />
              </div>
              <div className="field">
                <label htmlFor="m-reason">Why</label>
                <input id="m-reason" name="reason" required minLength={3} />
              </div>
            </ActionForm>
          </div>

          <div className="panel">
            <h3>Merges</h3>
            {d.merges.length === 0 ? (
              <p className="muted small">No merges.</p>
            ) : (
              d.merges.map((m) => (
                <div key={String(m.id)} className="stack small" style={{ marginBottom: 10 }}>
                  <div>
                    {m.kept_id === id ? "Kept here: " : "Merged into: "}
                    <Link href={`/places/${String(m.kept_id === id ? m.merged_id : m.kept_id)}`}>{String(m.kept_id === id ? m.merged_id : m.kept_id).slice(0, 8)}</Link>{" "}
                    · {m.by_staff ? who(m.by_staff) : "automatic"} · {formatTime(m.created_at as string)} {m.undone_at ? <span className="badge">split {formatTime(m.undone_at as string)}</span> : null}
                  </div>
                  {!m.undone_at ? (
                    <ActionForm action="merge.undo" fixed={{ mergeId: m.id }} submit="Split" variant="danger" inline>
                      <div className="field">
                        <input name="reason" placeholder="Why split (required)" aria-label="Why split" required minLength={3} />
                      </div>
                    </ActionForm>
                  ) : null}
                </div>
              ))
            )}
          </div>

          <div className="panel">
            <h3>Listing</h3>
            <ActionForm action="listing.status" fixed={{ table: "places", id }} submit="Change listing" inline
              confirmWhen={{ field: "status", is: "removed", ask: "Remove this place? Only the founder can bring it back." }}>
              <div className="field">
                <select name="status" aria-label="Listing" defaultValue={p.listing_status === "live" ? "hidden" : "live"}>
                  <option value="live">Live</option>
                  <option value="hidden">Hidden (page kept, out of feeds and search)</option>
                  <option value="removed">Removed (fake or takedown)</option>
                </select>
              </div>
              <div className="field">
                <input name="reason" placeholder="Why (required)" aria-label="Why" required minLength={3} />
              </div>
            </ActionForm>
          </div>
        </section>
      </div>
    </>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/src/components/ActionForm.tsx";
import { placeDetail, staffNames } from "@/src/server/data.ts";
import { requireStaff } from "@/src/server/session.ts";
import { formatTime, money, show } from "@/src/lib/format.ts";
import { brandWords } from "@/src/lib/brandWords.ts";
import { BOOKING_METHOD, LISTING_STATUS, PLACE_STATUS, inWords } from "@/src/lib/words.ts";

export const metadata = { title: "Place" };

const EDIT_FIELDS: { key: string; label: string; type?: string; words?: Readonly<Record<string, string>> }[] = [
  { key: "name", label: "Name" },
  { key: "category", label: "Category" },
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
  { key: "hours", label: "Hours (JSON)", type: "json" },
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

export default async function PlacePage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff("places");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [d, names] = await Promise.all([placeDetail(staff, id), staffNames(staff)]);
  if (!d) notFound();
  const p = d.place;
  const who = (uid: unknown) => (typeof uid === "string" ? (names[uid] ?? `staff ${uid.slice(0, 8)}`) : "system");
  const byField = new Map<string, typeof d.values>();
  for (const v of d.values) byField.set(String(v.field), [...(byField.get(String(v.field)) ?? []), v]);

  // One list, newest first: the decisions that hid, removed or showed it again, and the other saved changes.
  const changes = [
    ...d.trail.map((t) => ({
      key: `t${String(t.seq)}`,
      at: String(t.at),
      what: `${LISTING_WORDS[String(t.what)] ?? String(t.what)}${VIA_WORDS[String(t.via)] ?? ""}: ${String(t.reason ?? "no reason given")}`,
      by: who(t.actor),
    })),
    ...d.history.map((h) => ({
      key: `h${String(h.history_id)}`,
      at: String(h.valid_to),
      what: String(h.op),
      by: h.changed_by ? who(h.changed_by) : String(h.changed_role ?? "loader"),
    })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

  return (
    <>
      <div className="spread">
        <h1>{String(p.name)}</h1>
        <div className="row">
          <span className={`badge ${p.listing_status === "live" ? "ok" : "warn"}`}>{inWords(LISTING_STATUS, p.listing_status)}</span>
          <span className="badge">{inWords(PLACE_STATUS, p.status)}</span>
          {p.is_claimed ? <span className="badge ok">claimed by the venue</span> : null}
        </div>
      </div>
      <p className="muted small">
        {String(p.category)} · {String(p.address ?? "no address")} · {d.area ? String(d.area.name) : "no area"} · last checked {formatTime(p.last_verified as string | null)} · ID{" "}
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
                  <td>{field}</td>
                  <td>{field === "price_per_head_minor" ? money(p[field] as number) : field === "location" ? "map point" : show(p[field])}</td>
                  <td>
                    {vals.map((v) => {
                      const src = (Array.isArray(v.sources) ? v.sources[0] : v.sources) as { name?: string; key?: string; paused?: boolean; opted_out?: boolean } | null;
                      return (
                        <div key={String(v.id)} className={v.is_current ? undefined : "muted"}>
                          {v.is_current ? "✓ " : ""}
                          {src?.name ? brandWords(src.name) : src?.key}<span className="badge">{String(v.licence_class)}</span>
                          {src?.paused || src?.opted_out ? <span className="badge bad">stopped</span> : null} {field === "location" ? "" : `: ${show(v.value)}`}{" "}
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
          <p className="small">{d.external.length ? d.external.map((e) => `${String(e.system)}: ${String(e.external_id)}`).join(" · ") : "None"}</p>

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
            <ActionForm action="merge.create" fixed={{ kind: "place", keptId: id }} submit="Merge into this one" confirm="Merge the other place into this one? It will be hidden.">
              <div className="field">
                <label htmlFor="m-id">ID of the duplicate</label>
                <input id="m-id" name="mergedId" required pattern="[0-9a-fA-F-]{36}" />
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

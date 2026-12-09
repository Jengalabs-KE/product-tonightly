import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/src/server/session.ts";
import { formatDay } from "@/src/lib/format.ts";
import { CollectionForm } from "@/src/collections/CollectionForm.tsx";
import { canUseCollections } from "@/src/collections/contract.ts";
import { collectionRows, eventMemberIds, fileDefs, loadedDefs, memberIds, venuesByIds } from "@/src/collections/data.ts";
import { sameRules } from "@/src/collections/defs.ts";
import { readiness } from "@/src/collections/rules.ts";

export const metadata = { title: "Collections" };

export default async function Collections() {
  const staff = await requireStaff();
  if (!canUseCollections(staff.roles)) notFound();
  const isFounder = staff.roles.includes("founder");
  const [{ defs, unreadable }, rows, file] = await Promise.all([loadedDefs(staff), collectionRows(staff), isFounder ? fileDefs() : Promise.resolve(null)]);
  const bySlug = new Map(rows.map((r) => [r.slug, r]));
  const venues = await venuesByIds(staff, [...new Set(rows.flatMap((r) => memberIds(r.items)))]);
  const venueById = new Map(venues.map((v) => [v.id, v]));
  const order = file && file.ok ? file.defs.map((d) => d.slug) : [];
  // Stand-ins written by the staging seed: shown to people, but picked by rule, not checked by anyone.
  const demos = rows.filter((r) => r.published && r.slug?.startsWith("demo-"));
  const sorted = [...defs].sort((a, b) => (order.indexOf(a.slug) + 1 || 99) - (order.indexOf(b.slug) + 1 || 99) || a.slug.localeCompare(b.slug));
  const fileMoved =
    file && file.ok && (file.defs.length !== defs.length || file.defs.some((f) => { const d = defs.find((x) => x.slug === f.slug); return !d || !sameRules(d, f); }));

  return (
    <>
      <div className="spread">
        <h1>Collections</h1>
        <Link className="button" href="/queue">
          ← Verification queue
        </Link>
      </div>
      <p className="muted small">
        The twelve hand-picked lists the Explore tab shows. A collection holds only venues a person has checked inside its re-check days, keeps its
        &ldquo;never&rdquo; rules, and goes live only when it is full enough. Every change is in the activity log.
      </p>

      {demos.length > 0 ? (
        <div className="msg bad" role="alert" data-testid="demo-note">
          Demo collections are live ({demos.map((r) => r.title).join(", ")}). Nobody has checked their venues. Publishing the real collection takes its
          demo down.
        </div>
      ) : null}

      {unreadable.length > 0 ? (
        <div className="msg bad" role="alert">
          The rules for {unreadable.join(", ")} cannot be read. The founder loads them again from collections.toml.
        </div>
      ) : null}

      {isFounder ? (
        <section className="panel" aria-label="Rules" data-testid="rules-panel">
          <div className="spread">
            <strong>Rules</strong>
            <span className="muted small">
              {defs.length === 0 ? "No rules loaded yet." : `${defs.length} collections loaded.`}
              {fileMoved ? " collections.toml has changed since they were loaded." : ""}
            </span>
          </div>
          {file && !file.ok ? (
            <div className="msg bad" role="alert">
              {file.reason}
            </div>
          ) : file ? (
            <CollectionForm
              action="collection.define"
              fixed={{ definitions: file.defs }}
              submit={defs.length === 0 ? "Load the rules from collections.toml" : "Load the rules again from collections.toml"}
              variant={defs.length === 0 || fileMoved ? "primary" : "plain"}
              confirm="Load all rules from collections.toml? Collections already started take the new titles and rules at once."
              testId="load-rules"
            />
          ) : null}
        </section>
      ) : defs.length === 0 ? (
        <div className="msg bad" role="alert">
          No collection rules are loaded yet. The founder loads them from collections.toml on this page.
        </div>
      ) : null}

      <table data-testid="collections-table" style={{ marginTop: 12 }}>
        <thead>
          <tr>
            <th>Collection</th>
            <th>Kind</th>
            <th className="num">Items</th>
            <th>State</th>
            <th>Checks</th>
            <th>Live by</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {sorted.length === 0 ? (
            <tr>
              <td colSpan={7} className="muted">
                Nothing to show until the rules are loaded.
              </td>
            </tr>
          ) : (
            sorted.map((d) => {
              const row = bySlug.get(d.slug);
              const members = row ? memberIds(row.items).flatMap((id) => (venueById.has(id) ? [venueById.get(id)!] : [])) : [];
              // Events pass by themselves, so their checks are on the collection's own screen.
              const r = row && d.kind === "places" ? readiness(d, members, row.city_id) : null;
              const count = !row ? 0 : d.kind === "events" ? eventMemberIds(row.items).length : memberIds(row.items).length;
              return (
                <tr key={d.slug} data-testid="collection-row" data-slug={d.slug}>
                  <td>{row ? <Link href={`/collections/${row.id}`}>{d.title}</Link> : d.title}</td>
                  <td>{d.kind === "events" ? "Events" : "Places"}</td>
                  <td className="num">
                    {count} <span className="muted">of {d.min_items}–{d.max_items}</span>
                  </td>
                  <td>
                    {!row ? (
                      <span className="badge">Not started</span>
                    ) : row.published ? (
                      <span className="badge ok">Live since {formatDay(row.published_at)}</span>
                    ) : (
                      <span className="badge warn">Not published</span>
                    )}
                  </td>
                  <td>
                    {r ? (
                      r.failing.length > 0 ? (
                        <span className="badge bad">{r.failing.length} to fix</span>
                      ) : r.dueSoon.length > 0 ? (
                        <span className="badge warn">{r.dueSoon.length} due soon</span>
                      ) : (
                        <span className="muted">fresh</span>
                      )
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>{d.publish_by ? formatDay(d.publish_by) : "—"}</td>
                  <td>
                    {!row ? (
                      <CollectionForm action="collection.start" fixed={{ slug: d.slug }} submit="Start" variant="plain" />
                    ) : (
                      <Link href={`/collections/${row.id}`}>Open →</Link>
                    )}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
      <p className="muted small">
        Live music and the big dates of 2027 hold events, picked from the events hub. Titles and rules come from{" "}
        <code>ops/collections/collections.toml</code>; changing them needs the founder&apos;s yes.
      </p>
    </>
  );
}

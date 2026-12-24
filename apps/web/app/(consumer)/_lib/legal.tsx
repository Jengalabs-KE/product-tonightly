// The frame the legal pages share: the Draft line, the headings and lists, and dark ink on paper.
import { Notice, Text } from "@tonightly/ui-web";

// Paper has no dark theme and needs no menus.
const PRINT = `@media print{
.c-top,.c-tabs,.c-foot,.c-skip{display:none !important}
body,.tn-root,.c-page{background:#fff !important}
.c-page,.c-main{min-height:0 !important;padding:0 !important;margin:0 !important}
.c-terms,.c-terms *{color:#000 !important;background:transparent !important}
.c-terms h2{break-after:avoid}
.c-terms li,.c-terms p,.c-terms tr{break-inside:avoid}
}`;

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="c-stack">
      <Text variant="title-3" as="h2">{title}</Text>
      {children}
    </section>
  );
}

export function P({ children }: { children: React.ReactNode }) {
  return <Text variant="body" as="p">{children}</Text>;
}

export function List({ children, numbered }: { children: React.ReactNode; numbered?: boolean }) {
  const Tag = numbered ? "ol" : "ul";
  return <Tag className="c-stack tn-t-body" style={{ margin: 0, paddingLeft: "1.25rem", gap: "0.375rem" }}>{children}</Tag>;
}

export function LegalPage({ title, draft, children }: { title: string; draft?: boolean; children: React.ReactNode }) {
  return (
    <div className="c-wrap c-narrow c-stack c-terms" style={{ paddingTop: "1.5rem", maxWidth: 720, overflowWrap: "anywhere" }}>
      <style dangerouslySetInnerHTML={{ __html: PRINT }} />
      {draft ? <Notice tone="warning"><strong>Draft.</strong> A lawyer has not approved this text yet. Parts in [square brackets] are not filled in.</Notice> : null}
      <article className="c-stack">
        <Text variant="title-1" as="h1">{title}</Text>
        {children}
      </article>
    </div>
  );
}

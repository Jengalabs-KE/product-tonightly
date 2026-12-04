import { ThemeProvider } from "../theme";
import { Text } from "../components/Text";
import { stories, type Story } from "./stories";
import { StoryFrame as V2StoryFrame, stories as v2Stories } from "../v2/stories";

/** One story in a theme. Used by the gallery page and the snapshot tests. */
export function StoryFrame({ story, theme }: { story: Story; theme: "light" | "dark" }) {
  return (
    <ThemeProvider theme={theme} className="g-frame">
      <div data-story={story.id} data-theme-name={theme}>{story.render()}</div>
    </ThemeProvider>
  );
}

/** Every story, light and dark side by side. */
export function Gallery({ only }: { only?: string }) {
  const list = only ? stories.filter((s) => s.id === only) : stories;
  const groups = [...new Set(list.map((s) => s.group))];
  // The v2 kit's stories follow the v1 ones (?story=v2-<id> shows one of them alone).
  const v2List = only ? v2Stories.filter((s) => `v2-${s.id}` === only) : v2Stories;
  return (
    <ThemeProvider theme="light" className="g-page">
      <header className="g-head">
        <Text variant="title-1">Tonightly web kit</Text>
        <Text variant="body" color="text-2">Every component in light and dark. Press Tab to walk the controls; set your browser text size larger to check scaling.</Text>
        <nav className="g-nav" aria-label="Stories">
          {list.map((s) => <a key={s.id} href={`#${s.id}`}>{s.title}</a>)}
        </nav>
      </header>
      {groups.map((g) => (
        <section key={g} aria-labelledby={`g-${g}`}>
          <Text variant="overline" color="muted" as="h2" id={`g-${g}`} className="g-group">{g}</Text>
          {list.filter((s) => s.group === g).map((s) => (
            <article key={s.id} id={s.id} className="g-story">
              <Text variant="title-3" as="h3">{s.title}</Text>
              {s.notes ? <Text variant="caption" color="muted" as="p" className="g-notes">{s.notes}</Text> : null}
              <div className="g-pair">
                <StoryFrame story={s} theme="light" />
                <StoryFrame story={s} theme="dark" />
              </div>
            </article>
          ))}
        </section>
      ))}
      {v2List.length ? (
        <section aria-labelledby="g-v2">
          <Text variant="overline" color="muted" as="h2" id="g-v2" className="g-group">Kit v2 (Cobalt)</Text>
          {v2List.map((s) => (
            <article key={s.id} id={`v2-${s.id}`} className="g-story">
              <Text variant="title-3" as="h3">{`${s.component} · ${s.state}`}</Text>
              <div className="g-pair">
                <div className="g-frame g-v2"><V2StoryFrame story={s} theme="light" /></div>
                <div className="g-frame g-v2"><V2StoryFrame story={s} theme="dark" /></div>
              </div>
            </article>
          ))}
        </section>
      ) : null}
    </ThemeProvider>
  );
}

import { PlacesExplorer } from "@/components/PlacesExplorer";

export default function HomePage() {
  return (
    <main className="page">
      <header className="topbar">
        <picture>
          <source srcSet="/tonightly-wordmark-dark.svg" media="(prefers-color-scheme: dark)" />
          <img src="/tonightly-wordmark.svg" alt="Tonightly" height={28} />
        </picture>
        <span className="tagline">Tonight, sorted.</span>
      </header>
      <PlacesExplorer />
    </main>
  );
}

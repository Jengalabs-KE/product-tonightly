"use client";

export default function ConsoleError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="panel" role="alert">
      <h1>Something went wrong</h1>
      <p>{error.message.startsWith("Could not") ? error.message : "The page could not load. Reload it to see what was saved."}</p>
      <button onClick={reset}>Try again</button>
    </div>
  );
}

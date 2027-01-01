"use client";
// The place page's picture: the venue's photo with its credit, or one drawing on the phone and none on a wide screen,
// with no line about it. A photo that cannot be read gives way to the drawing, and its credit goes with it.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Text } from "@tonightly/ui-web";

type Photo = { src: string; alt: string; credit: string };

export function PlaceGallery({ photo, art }: { photo: Photo | null; art: ReactNode }) {
  const [failed, setFailed] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  // The photo can fail before this code runs in the browser, and then no error event is heard.
  useEffect(() => {
    if (img.current && photoFailed(img.current)) setFailed(true);
  }, []);
  if (!photo || failed) return <div className="c-gallery c-gallery-art" aria-hidden>{art}</div>;
  return (
    <>
      <div className="c-gallery">
        {/* A plain img from this site's own photo route (the content policy allows our images only), sized by its box. */}
        <img ref={img} src={photo.src} alt={photo.alt} onError={() => setFailed(true)} data-testid="place-photo" />
      </div>
      <Text variant="caption" color="muted" as="p" style={{ marginTop: 6 }}>Photo: {photo.credit}</Text>
    </>
  );
}

/** Loading is over and there is no picture. */
export const photoFailed = (img: { complete: boolean; naturalWidth: number }): boolean => img.complete && img.naturalWidth === 0;

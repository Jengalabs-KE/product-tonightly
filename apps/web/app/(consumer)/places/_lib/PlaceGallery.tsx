"use client";
// The place page's picture row: the venue's photo first when there is one, drawn art for the rest. A
// photo that cannot be read gives way to the art, and its credit goes with it.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Text } from "@tonightly/ui-web";

type Photo = { src: string; alt: string; credit: string };

export function PlaceGallery({ photo, lead, children }: { photo: Photo | null; lead: ReactNode; children: ReactNode }) {
  const [failed, setFailed] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  // The photo can fail before this code runs in the browser, and then no error event is heard.
  useEffect(() => {
    if (img.current && photoFailed(img.current)) setFailed(true);
  }, []);
  const shown = failed ? null : photo;
  return (
    <>
      <div className="c-gallery" aria-hidden={shown ? undefined : true}>
        {shown ? (
          // A plain img from this site's own photo route (the content policy allows our images only), sized by the grid.
          <img ref={img} src={shown.src} alt={shown.alt} onError={() => setFailed(true)} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} data-testid="place-photo" />
        ) : (
          lead
        )}
        {children}
      </div>
      <Text variant="caption" color="muted" as="p" style={{ marginTop: 6 }}>
        {shown ? `Photo: ${shown.credit}. Illustrations fill the rest.` : photo ? "The photo could not be loaded. Illustrations stand in for now." : "Illustrations stand in until the venue adds photos."}
      </Text>
    </>
  );
}

/** Loading is over and there is no picture. */
export const photoFailed = (img: { complete: boolean; naturalWidth: number }): boolean => img.complete && img.naturalWidth === 0;

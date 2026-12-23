"use client";
// Pages cross-fade instead of cutting (design/MOTION.md: "Web page swap"). The mark below changes width with
// the address. React then has the browser take a picture of the whole window and fade it into the new page: it
// skips that picture when nothing it watches changed size. One picture of the window, so the bars that are
// the same on both pages stay still. A change of filter, a refresh or late data inside a page does not fade,
// and neither does going back, so the old scroll place is there at once. Times and Reduce Motion: app/globals.css.
import { usePathname } from "next/navigation";
import { useEffect, useState, ViewTransition } from "react";

export function PageFade() {
  const path = usePathname();
  const [mark, setMark] = useState({ path, width: 1, fresh: false });
  if (mark.path !== path) setMark({ path, width: mark.width === 1 ? 2 : 1, fresh: true });
  useEffect(() => {
    // On only for the change of page itself, so later updates inside the page start no fade.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (mark.fresh) setMark((m) => ({ ...m, fresh: false }));
  }, [mark.fresh]);
  return (
    <ViewTransition update={mark.fresh ? "page-fade" : "none"} default="none">
      <span className="page-fade" style={{ width: mark.width }} aria-hidden />
    </ViewTransition>
  );
}

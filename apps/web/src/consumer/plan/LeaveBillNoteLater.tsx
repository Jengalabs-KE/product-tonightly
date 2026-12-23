"use client";
// The leave sheet's bill note, downloaded when the sheet opens and not with the first screen (300 KB budget).
// If the download fails nothing is shown, as when the note's own call fails.
import { lazy, Suspense } from "react";

const Note = lazy(() => import("./LeaveBillNote").then((m) => ({ default: m.LeaveBillNote }), () => ({ default: () => null })));

export const LeaveBillNote = (p: { planId: string; meId: string }) => <Suspense><Note {...p} /></Suspense>;

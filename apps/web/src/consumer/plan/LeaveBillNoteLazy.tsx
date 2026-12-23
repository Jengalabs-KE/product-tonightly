"use client";
// The bill note is only read in the leave sheet, so its code comes when the sheet opens. The plan page is at its
// weight limit. If it cannot be fetched nothing shows, as when the bill itself cannot be read.
import { lazy, Suspense } from "react";

const Note = lazy(() => import("./LeaveBillNote").then((m) => ({ default: m.LeaveBillNote }), () => ({ default: () => null })));

export const LeaveBillNote = (p: { planId: string; meId: string }) => <Suspense><Note {...p} /></Suspense>;

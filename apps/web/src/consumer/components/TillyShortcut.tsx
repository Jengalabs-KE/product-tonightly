"use client";
// Mounted once in the consumer layout: the "/" key on any consumer page fires TILLY_OPEN_EVENT on window.
// It draws nothing and opens nothing; the Tilly panel listens for the event when it lands.
import { useEffect } from "react";
import { bindTillyShortcut, TILLY_OPEN_EVENT } from "../lib/tillyShortcut";

export function TillyShortcut() {
  useEffect(() => bindTillyShortcut(window, () => window.dispatchEvent(new CustomEvent(TILLY_OPEN_EVENT))), []);
  return null;
}

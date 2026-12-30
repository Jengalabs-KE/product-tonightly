import { act, waitFor } from "@testing-library/react";
import { expect } from "vitest";

/**
 * Waits until a row or button hears a press. It is on the page a moment before that: the web build
 * starts listening in an effect, and marks the element with this property when it does. A press
 * sent in between is lost.
 */
export const listening = (el: Element) => waitFor(() => expect(el).toHaveProperty("__reactResponderId"));

/**
 * Waits until React has run the effects of what is on the page now. A button can show, even enabled,
 * a moment before the press it will answer is the new one.
 */
export const hookedUp = () => act(() => new Promise<void>((r) => setImmediate(r)));

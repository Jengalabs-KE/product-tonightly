import { act } from "@testing-library/react";
import { expect } from "vitest";

/**
 * Gives a row or button one turn to hear a press, and fails if it does not by then. It is on the page a
 * moment before that: the web build starts listening in an effect, and marks the element with this
 * property when it does. A press sent in between is lost.
 */
export const listening = async (el: Element) => {
  await hookedUp();
  expect(el).toHaveProperty("__reactResponderId");
};

/**
 * Waits until React has run the effects of what is on the page now. A button can show, even enabled,
 * a moment before the press it will answer is the new one.
 *
 * It waits one turn and checks nothing. It works because React queued its own turn first, in the same
 * queue: it rests on the order of turns. For a row or button that has only just shown, use
 * `listening`, which looks at the element. That does not help when the element already listens and
 * only its press is still the old one.
 */
export const hookedUp = () => act(() => new Promise<void>((r) => setImmediate(r)));

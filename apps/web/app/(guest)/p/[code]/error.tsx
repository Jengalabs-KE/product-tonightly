"use client";

import { Message } from "../../_components/guest/Message";

/**
 * If the page breaks while it loads (anything the API call did not already turn into a message),
 * the guest sees the same calm "couldn't load this plan" with a Try again button, and no plan data.
 */
export default function GuestPlanError() {
  return <Message kind="unavailable" code="" />;
}

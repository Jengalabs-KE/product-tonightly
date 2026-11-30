/**
 * LOCAL MOCK of the party routes B31 will add. Server only, and only when GUEST_PARTY_MOCK=1.
 * Data: the fixture party "Kevin's birthday" from @tonightly/fixtures (made up). RSVPs live in
 * memory per guest; with "approval needed" on, the mock host lets a guest in 4 seconds after a
 * going or maybe answer, so the hidden-address step can be seen. Delete when B31 lands.
 */
import { buildWorld } from "@tonightly/fixtures";
import type { MyRsvp, PartyPreview, PartyView, RsvpBody } from "./party";

/** On only when asked for, and never in staging or production. */
export const partyMockOn = () =>
  process.env.GUEST_PARTY_MOCK === "1" && !["staging", "production"].includes(process.env.TONIGHTLY_ENV ?? "local");

type Party = { preview: PartyPreview; address: string | null; linkCode: string };
let parties: Map<string, Party> | null = null;

function load(): Map<string, Party> {
  if (parties) return parties;
  const w = buildWorld();
  parties = new Map();
  for (const plan of w.tables.plans.filter((p) => p.kind === "party")) {
    const d = w.tables.party_details.find((x) => x.plan_id === plan.id);
    if (!d || !plan.link_code) continue;
    const host = w.tables.users.find((u) => u.id === d.host_id);
    const area = w.tables.areas.find((a) => a.id === plan.area_id);
    const going = w.tables.party_rsvps.filter((r) => r.plan_id === plan.id && r.answer === "going" && r.accepted).length;
    parties.set(plan.link_code, {
      linkCode: plan.link_code,
      address: d.private_address,
      preview: {
        planId: plan.id,
        title: plan.title ?? "A party",
        type: d.type,
        hostFirstName: host?.first_name ?? null,
        planDate: plan.date,
        window: plan.proposed_window,
        areaName: area?.name ?? null,
        adultsOnly: d.adults_only,
        plusOnesAllowed: d.plus_ones_allowed,
        rsvpDeadline: d.rsvp_deadline,
        questions: d.questions,
        approvalNeeded: plan.settings.approval_needed === true,
        joinable: true,
        goingCount: going,
      },
    });
  }
  return parties;
}

const rsvps = new Map<string, MyRsvp & { at: number }>();
const ACCEPT_AFTER_MS = 4000;

export function mockPreview(code: string): PartyPreview | null {
  return load().get(code)?.preview ?? null;
}

export function mockView(code: string, guestId: string, now = Date.now()): PartyView | null {
  const p = load().get(code);
  if (!p) return null;
  const r = rsvps.get(`${code}:${guestId}`) ?? null;
  if (r && !r.accepted && r.answer !== "cant" && now - r.at >= ACCEPT_AFTER_MS) r.accepted = true;
  const rsvp = r ? { answer: r.answer, accepted: r.accepted, answers: r.answers, plusOnes: r.plusOnes } : null;
  // The address only after an accepted RSVP, as the B08 policy and docs/product/09 say.
  return { party: p.preview, rsvp, address: rsvp?.accepted && rsvp.answer !== "cant" ? p.address : null };
}

export function mockRsvp(code: string, guestId: string, body: RsvpBody, now = Date.now()): PartyView | null {
  const p = load().get(code);
  if (!p) return null;
  const key = `${code}:${guestId}`;
  const before = rsvps.get(key);
  const accepted = body.answer === "cant" ? false : !p.preview.approvalNeeded || (before?.accepted ?? false);
  rsvps.set(key, { answer: body.answer, answers: body.answers, plusOnes: body.plusOnes, accepted, at: now });
  return mockView(code, guestId, now);
}

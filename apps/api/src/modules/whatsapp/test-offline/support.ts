import { FakeClock, FakeGraph, InboundBuilder } from "../lib";
import { loadWhatsappConfig } from "../config";
import type { Config } from "../../../config";
import { WA_TEST_KEYS } from "../../../../test/wa-keys";
import { PeopleGateway, FixtureSuggestions, MemoryBookingPort } from "../../../../../../services/whatsapp/src/people/index";

export const API_CONFIG = { env: "test", port: 5181 } as unknown as Config;

/** A gateway on the simulator the way the runtime builds one (same switch, same fixture suggestions, an in-memory hand-off). */
export function simGateway(env: Record<string, string> = {}) {
  const wa = loadWhatsappConfig(API_CONFIG, { ...WA_TEST_KEYS, ...env });
  const clock = new FakeClock("2026-12-03T06:00:00Z"); // Thursday 9:00 in Nairobi
  const graph = new FakeGraph([wa.gateway.phoneNumberId]);
  const booking = new MemoryBookingPort();
  const gw = new PeopleGateway(wa.gateway, { clock, transport: graph, random: () => 0, people: { enabled: wa.peopleFlow, booking, suggestions: new FixtureSuggestions() } });
  const inbound = new InboundBuilder({ appSecret: wa.gateway.appSecret, phoneNumberId: wa.gateway.phoneNumberId, displayNumber: wa.gateway.displayNumber, businessAccountId: wa.gateway.businessAccountId });
  const say = async (phone: string, text: string, name = "Wanjiru Demo") => {
    const b = inbound.text(phone, text, clock.now(), name);
    clock.advance(20_000);
    return gw.handleWebhook(b.raw, b.signature);
  };
  const tap = async (phone: string, id: string) => {
    const b = inbound.button(phone, id, "tap", clock.now(), undefined, graph.last(phone)?.messageId);
    clock.advance(20_000);
    return gw.handleWebhook(b.raw, b.signature);
  };
  return { wa, clock, graph, booking, gw, say, tap };
}

export const ORGANISER = "15550100003";
export const FRIEND = "15550100002";

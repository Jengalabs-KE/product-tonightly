import { VENUE_REPLIES, buildWorld, type WorldOptions } from "@tonightly/fixtures";
import { FakeClock } from "./clock.js";
import { FakeModel } from "./model.js";
import { FakeMpesa } from "./payments.js";
import { FakeSms } from "./sms.js";
import { FakeWhatsApp } from "./whatsapp.js";

export { FakeClock } from "./clock.js";
export { RealNumberError, assertFakePhone, assertFakeTill } from "./guard.js";
export { FakeSms, type SmsMessage, type SmsProvider } from "./sms.js";
export { DEFAULT_TEMPLATES, FakeWhatsApp, OptedOutError, OutsideWindowError, UnknownTemplateError, type WaEvent, type WaOutbound, type WaStatus } from "./whatsapp.js";
export { BudgetExceededError, FAKE_PRICES, FakeModel, ProviderDownError, UnrecordedCallError, type ModelRequest, type ModelResponse, type Tier } from "./model.js";
export { FakeMpesa, PaymentRuleError, type PayerOutcome, type StkCallback, type StkPushAccepted, type StkPushInput } from "./payments.js";

export interface Fakes {
  clock: FakeClock;
  sms: FakeSms;
  whatsapp: FakeWhatsApp;
  model: FakeModel;
  mpesa: FakeMpesa;
  world: ReturnType<typeof buildWorld>;
}

/**
 * Everything a test needs in one call: the fixture world, one shared clock
 * set to the world's anchor, and every fake provider wired to it. The
 * scripted fake venues are loaded into the WhatsApp fake, and the model
 * fake has the fixture recordings.
 */
export function createFakes(opts: WorldOptions = {}): Fakes {
  const world = buildWorld(opts);
  const clock = new FakeClock(world.meta.anchor);
  const whatsapp = new FakeWhatsApp(clock);
  whatsapp.useVenueScripts(world.fake_venues, VENUE_REPLIES);
  return {
    clock,
    sms: new FakeSms(clock),
    whatsapp,
    model: new FakeModel(clock).withFixtureRecordings(),
    mpesa: new FakeMpesa(clock),
    world,
  };
}

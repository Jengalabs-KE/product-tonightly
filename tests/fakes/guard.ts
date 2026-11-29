import { isFakePhone, isFakeTill } from "@tonightly/fixtures";

/** Thrown when a test tries to reach a number outside the fake range. */
export class RealNumberError extends Error {
  constructor(what: string, value: string) {
    super(`${what} ${value} is not in the fake range. Fakes only talk to fixture numbers (+254 000...).`);
    this.name = "RealNumberError";
  }
}

export function assertFakePhone(phone: string): void {
  if (!isFakePhone(phone)) throw new RealNumberError("Phone number", phone);
}

export function assertFakeTill(till: string): void {
  if (!isFakeTill(till)) throw new RealNumberError("Till", till);
}

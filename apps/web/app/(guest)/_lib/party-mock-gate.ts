/**
 * Is the local party mock on? Only when GUEST_PARTY_MOCK=1 AND TONIGHTLY_ENV is "local" or "test",
 * so a leftover flag can never switch it on anywhere else. Kept apart from party-mock.ts so the
 * fixtures are loaded only when the mock is on.
 */
export const partyMockOn = (): boolean =>
  process.env.GUEST_PARTY_MOCK === "1" && ["local", "test"].includes(process.env.TONIGHTLY_ENV ?? "");

export const loadPartyMock = () => import("./party-mock");
